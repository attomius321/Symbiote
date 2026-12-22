import { markdownNodes, useMarkdown } from '../ui/markdown.js';
import { readSkill } from './skills.js';

/**
 * A skill as it reads (V64, decision 461; V119): its name as the heading, what it is for under it,
 * then its instructions.
 */
export function SkillPreview({
  name,
  text,
}: {
  /** Its folder's name, which stands in for one its frontmatter does not give. */
  name: string;
  text: string;
}) {
  const lexer = useMarkdown();
  const read = readSkill(text);
  const fields = typeof read.frontmatter === 'object' ? read.frontmatter.fields : null;
  const said = (key: string) => {
    const value = fields?.get(key);
    return value?.kind === 'text' ? value.value.trim() : '';
  };
  const description = said('description');
  return (
    <div className="skills-preview markdown doc" tabIndex={0}>
      <h2>{said('name') || name}</h2>
      {description && <p className="skills-preview-about">{description}</p>}
      {read.body.trim() === '' ? (
        <p className="muted">No instructions after the frontmatter yet.</p>
      ) : lexer ? (
        markdownNodes(lexer(read.body))
      ) : (
        <p>{read.body}</p>
      )}
    </div>
  );
}
