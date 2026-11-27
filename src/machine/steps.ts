/** Wizard steps, kept free of XState so the landing page can import them cheaply. */
export const STEPS = [
  { id: 'systems', title: 'Affected systems' },
  { id: 'snapshot', title: 'Clean snapshot' },
  { id: 'preview', title: 'Preview changes' },
  { id: 'target', title: 'Target and options' },
  { id: 'confirm', title: 'Confirm' },
  { id: 'progress', title: 'Recovery' },
  { id: 'done', title: 'Summary' },
] as const;

export type StepId = (typeof STEPS)[number]['id'];
export type EditableStep = 'systems' | 'snapshot' | 'preview' | 'target' | 'confirm';
