// Settings' Appearance section (V51; V119, decision 1256): how Symbiote looks and where its parts
// stand. The theme, the text size and Git's details are this browser's; the background, the accent and
// the window's buttons are this machine's, the same in every window of Symbiote's
// (`shell/appearance.ts`).
import { useState } from 'react';
import { ACCENTS, setAppearance, useAppearance, type Appearance } from '../shell/appearance.js';
import { setTextSize, useTextSize, type TextSize } from '../shell/text-size.js';
import { setTheme, useTheme, type Theme } from '../shell/theme.js';
import { setDetailsPlace, useDetailsPlace, type DetailsPlace } from '../history/details.js';
import { tip } from '../ui/tip.js';
import { BackgroundPart } from './BackgroundPart.js';
import {
  Choice,
  Column,
  Columns,
  Group,
  Row,
  SettingsAlert,
  SettingsSection,
} from './SettingsSection.js';

const THEMES: readonly { theme: Theme; label: string }[] = [
  { theme: 'light', label: 'Light' },
  { theme: 'dark', label: 'Dark' },
  { theme: 'system', label: 'Auto' },
];

/** The text size (V87c, decision 763): the body at 14, 15 or 16 px. */
const TEXT_SIZE_CHOICES: readonly { value: TextSize; label: string }[] = [
  { value: 'compact', label: 'Compact' },
  { value: 'default', label: 'Default' },
  { value: 'large', label: 'Large' },
];

/** Where Git's details pane goes (V66b, decision 478). */
const PLACES: readonly { value: DetailsPlace; label: string }[] = [
  { value: 'right', label: 'Right' },
  { value: 'below', label: 'Below' },
];

const SIDES: readonly { value: Appearance['buttons']; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'right', label: 'Right' },
];

export function AppearancePage() {
  const theme = useTheme();
  const textSize = useTextSize();
  const place = useDetailsPlace();
  const { accent, buttons } = useAppearance();
  const [refused, setRefused] = useState<string | null>(null);
  /** Shown at once and kept for this machine; refused, the look before it is back and why is said. */
  const change = (next: Partial<Appearance>) => {
    setRefused(null);
    setAppearance(next).catch((failed: unknown) =>
      setRefused(`It could not be kept: ${(failed as Error).message}`),
    );
  };
  return (
    <SettingsSection label="Appearance">
      {refused && <SettingsAlert error>{refused}</SettingsAlert>}
      <Columns>
        <Column>
          <BackgroundPart onChange={change} onRefused={setRefused} />
        </Column>
        <Column>
          <Group>
            <Row name="Theme" about="Auto follows the system" className="settings-themes">
              {THEMES.map((choice) => (
                <button
                  key={choice.theme}
                  type="button"
                  className="theme-choice"
                  aria-pressed={theme === choice.theme}
                  onClick={() => setTheme(choice.theme)}
                >
                  <span className={`theme-picture ${choice.theme}`} aria-hidden="true">
                    <i />
                    <b />
                  </span>
                  {choice.label}
                </button>
              ))}
            </Row>
          </Group>
          <Group>
            <Row
              name="Accent colour"
              about="Selection, the default button, and what waits for you"
              region
            >
              <span className="accent-choices" role="group" aria-label="Accent colour">
                {ACCENTS.map(({ id, name }) => (
                  <button
                    key={id}
                    type="button"
                    className={`accent-choice ${id}`}
                    aria-label={name}
                    aria-pressed={accent === id}
                    {...tip(name)}
                    onClick={() => change({ accent: id })}
                  />
                ))}
              </span>
            </Row>
            <Row
              name="Text size"
              about="Body text at 14, 15 or 16 points; the terminal keeps its own"
              region
            >
              <Choice
                label="Text size"
                choices={TEXT_SIZE_CHOICES}
                value={textSize}
                onPick={setTextSize}
              />
            </Row>
            <Row
              name="Commit details"
              about="In Git, beside the commits; under them in a narrow window"
              region
            >
              <Choice
                label="Commit details"
                choices={PLACES}
                value={place}
                onPick={setDetailsPlace}
              />
            </Row>
            <Row
              name="Window buttons"
              about="Close, minimize and zoom, where Symbiote draws the window's frame"
              region
            >
              <Choice
                label="Window buttons"
                choices={SIDES}
                value={buttons}
                onPick={(side) => change({ buttons: side })}
              />
            </Row>
          </Group>
        </Column>
      </Columns>
    </SettingsSection>
  );
}
