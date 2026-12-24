// The breaks that would not compile (V120): a slip the compiler refuses needs no test. Asked of what
// a person could write by mistake, in the project's own configuration.
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Project, ts } from 'ts-morph';
import { isAnyConfig, isSolutionStyle } from './configs.js';
import type { BrokenFile } from './places.js';
import { configPaths, readJson, referencedConfigs, workspacePaths } from './project.js';

/** Where ts-morph has the language's own types, `Promise` or `Array`: in memory, for its compiler has
 * no files beside it. */
const LIBRARY = '/node_modules/typescript/lib/';

/** Something is not used any more: no error of the code that is. */
const UNUSED = new Set([6133, 6192, 6196, 6198]);

/**
 * The ids of the breaks among `files` that add an error to their file. `root` holds the project's
 * files; those given are read as they are given, whatever stands there.
 */
export function refusedBreaks(
  root: string,
  files: readonly BrokenFile[],
  asked: (id: number) => boolean = () => true,
): Set<number> {
  const refused = new Set<number>();
  const workspace = workspacePaths(root);
  const byConfig = new Map<string, BrokenFile[]>();
  for (const file of files) {
    if (!file.breaks.some((b) => b.other !== undefined && asked(b.id))) continue;
    const config = configOf(root, file.path);
    if (config) byConfig.set(config, [...(byConfig.get(config) ?? []), file]);
  }
  for (const [config, held] of byConfig) {
    const texts = new Map(files.map((f) => [join(root, f.path), f.text]));
    const project = openProject(config, workspace, texts);
    if (!project) continue;
    for (const { path, text, breaks } of held) {
      const file = join(root, path);
      const before = project.errors(file);
      for (const b of breaks) {
        if (b.other === undefined || !asked(b.id)) continue;
        project.write(file, text.slice(0, b.at[0]) + b.other + text.slice(b.at[1]));
        const after = project.errors(file);
        if (before !== null && after !== null && after > before) refused.add(b.id);
      }
      project.write(file, text);
    }
  }
  return refused;
}

/** The nearest folder's configuration that holds the file: the app's own before `tsconfig.json`. */
function configOf(root: string, path: string): string | undefined {
  const file = join(root, path);
  for (let folder = dirname(file); ; folder = dirname(folder)) {
    const names = existsSync(folder) ? readdirSync(folder).filter(isAnyConfig).sort() : [];
    const found = names
      .map((name) => join(folder, name))
      .flatMap((c) => (isSolutionStyle(readJson(c)) ? referencedConfigs(c) : [c]))
      .find((c) => parsed(c)?.fileNames.some((name) => name === file));
    if (found) return found;
    if (folder === root || dirname(folder) === folder) return undefined;
  }
}

function parsed(config: string): ts.ParsedCommandLine | undefined {
  try {
    return ts.getParsedCommandLineOfConfigFile(
      config,
      {
        noEmit: true,
        // Symbiote may have built the project with the breaks in it: it tells a build not to check.
        noCheck: false,
        composite: false,
        incremental: false,
        declaration: false,
        declarationMap: false,
        ignoreDeprecations: '6.0',
      },
      { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => undefined },
    );
  } catch {
    return undefined;
  }
}

/** A project whose changed files are held in memory: `write` puts another text in one. */
function openProject(
  config: string,
  workspace: Record<string, string[]>,
  texts: Map<string, string>,
) {
  const read = parsed(config);
  if (!read) return undefined;
  const options: ts.CompilerOptions = {
    ...read.options,
    paths: { ...workspace, ...configPaths(config) },
  };
  delete options.rootDir;
  delete options.outDir;
  const library = new Project({ useInMemoryFileSystem: true }).getModuleResolutionHost();
  const files = (path: string) => (path.startsWith(LIBRARY) ? library : ts.sys);
  const versions = new Map([...texts.keys()].map((file) => [file, 1]));
  const others = new Map<string, ts.IScriptSnapshot | undefined>();
  const service = ts.createLanguageService({
    getScriptFileNames: () => read.fileNames,
    getScriptVersion: (file) => String(versions.get(file) ?? 0),
    getScriptSnapshot: (file) => {
      const own = texts.get(file);
      if (own !== undefined) return ts.ScriptSnapshot.fromString(own);
      if (!others.has(file)) {
        const text = files(file).readFile(file);
        others.set(file, text === undefined ? undefined : ts.ScriptSnapshot.fromString(text));
      }
      return others.get(file);
    },
    getCurrentDirectory: () => dirname(config),
    getCompilationSettings: () => options,
    getDefaultLibFileName: (o) => LIBRARY + ts.getDefaultLibFileName(o),
    fileExists: (file) => files(file).fileExists(file),
    readFile: (file) => files(file).readFile(file),
    directoryExists: (folder) => ts.sys.directoryExists(folder),
    getDirectories: (folder) => ts.sys.getDirectories(folder),
    // Without it a workspace's package reached by its link would be a second copy of it.
    realpath: (path) => ts.sys.realpath?.(path) ?? path,
  });
  return {
    write(file: string, text: string) {
      texts.set(file, text);
      versions.set(file, (versions.get(file) ?? 0) + 1);
    },
    /** How many errors a file has; null while it does not even parse. */
    errors(file: string): number | null {
      if (service.getSyntacticDiagnostics(file).length > 0) return null;
      return service.getSemanticDiagnostics(file).filter((d) => !UNUSED.has(d.code)).length;
    },
  };
}
