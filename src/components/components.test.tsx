import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useMachine } from '@xstate/react';
import { useEffect } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { buildSnapshots, recommendedSnapshot } from '../data/fleet';
import { recoveryMachine } from '../machine/recoveryMachine';
import Recover from '../routes/Recover';
import { SnapshotStep } from '../steps/SnapshotStep';
import { Stepper } from './Stepper';

describe('Stepper', () => {
  it('marks the current step and only lets completed steps be revisited', async () => {
    const onGoto = vi.fn();
    render(<Stepper current="preview" canRevisit onGoto={onGoto} />);
    const nav = screen.getByRole('navigation', { name: 'Recovery steps' });
    const items = within(nav).getAllByRole('listitem');
    expect(items[2]).toHaveAttribute('aria-current', 'step');

    // Completed steps are buttons; the current and future ones are not.
    const buttons = within(nav).getAllByRole('button');
    expect(buttons).toHaveLength(2);
    await userEvent.click(buttons[0]!);
    expect(onGoto).toHaveBeenCalledWith('systems');
  });

  it('locks every step while a recovery runs', () => {
    render(<Stepper current="progress" canRevisit={false} onGoto={() => {}} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});

function SnapshotHarness() {
  const [state, send] = useMachine(recoveryMachine, { input: { systemIds: ['db-ledger-02'] } });
  useEffect(() => send({ type: 'NEXT' }), [send]);
  return state.value === 'snapshot' ? <SnapshotStep state={state} send={send} /> : null;
}

describe('SnapshotStep', () => {
  it('preselects the recommended snapshot and disables encrypted ones', () => {
    render(<SnapshotHarness />);
    const radios = screen.getAllByRole('radio');
    const snaps = buildSnapshots(['db-ledger-02']);
    const recIndex = snaps.findIndex((s) => s.id === recommendedSnapshot(snaps)?.id);
    expect(radios[recIndex]).toHaveAttribute('aria-checked', 'true');
    const encrypted = radios.filter((r) => r.getAttribute('aria-disabled') === 'true');
    expect(encrypted).toHaveLength(snaps.filter((s) => s.status === 'encrypted').length);
    expect(screen.getByText('Recommended snapshot')).toBeInTheDocument();
  });

  it('asks for an acknowledgement when a suspicious snapshot is picked', async () => {
    render(<SnapshotHarness />);
    const snaps = buildSnapshots(['db-ledger-02']);
    const suspiciousIndex = snaps.findIndex((s) => s.status === 'suspicious');
    await userEvent.click(screen.getAllByRole('radio')[suspiciousIndex]!);
    expect(screen.getByRole('checkbox', { name: /may contain compromised files/ })).not.toBeChecked();
  });

  it('moves between selectable snapshots with arrow keys', async () => {
    render(<SnapshotHarness />);
    const radios = screen.getAllByRole('radio');
    const checked = radios.find((r) => r.getAttribute('aria-checked') === 'true')!;
    checked.focus();
    await userEvent.keyboard('{ArrowLeft}');
    const now = screen.getAllByRole('radio').find((r) => r.getAttribute('aria-checked') === 'true')!;
    expect(now).not.toBe(checked);
    expect(now).toHaveFocus();
  });
});

describe('Recover wizard', () => {
  it('keeps Start recovery disabled until the server name is typed exactly', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/recover']}>
        <Recover />
      </MemoryRouter>,
    );

    const btn = (name: string) => screen.getByRole('button', { name });
    expect(btn('Continue to snapshots')).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /db-ledger-02/ }));
    await user.click(btn('Continue to snapshots'));
    await screen.findByRole('heading', { name: 'Pick a clean snapshot' });
    await user.click(btn('Preview changes'));
    await screen.findByRole('heading', { name: 'Preview what changes' });
    await user.click(btn('Choose a target'));
    await screen.findByRole('heading', { name: 'Choose where to restore' });
    await user.click(btn('Review and confirm'));
    await screen.findByRole('heading', { name: 'Confirm the recovery' });

    const start = screen.getByRole('button', { name: 'Start recovery' });
    const input = screen.getByLabelText(/To confirm, type/);
    expect(start).toBeDisabled();
    await user.type(input, 'DB-LEDGER-02');
    expect(start).toBeDisabled();
    expect(screen.getByText(/Does not match/)).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, 'db-ledger-02');
    expect(start).toBeEnabled();
  });

  it('moves focus to the new step heading', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/recover']}>
        <Recover />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('checkbox', { name: /web-portal-02/ }));
    await user.click(screen.getByRole('button', { name: 'Continue to snapshots' }));
    const heading = await screen.findByRole('heading', { name: 'Pick a clean snapshot' });
    await vi.waitFor(() => expect(heading).toHaveFocus());
  });
});
