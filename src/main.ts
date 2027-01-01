import { AssociationExplorer } from './explorer';
import { JsonAssociationSource } from './source';

const LOOKUP_ELEMENT_ID = 'lookup-word';

async function start(): Promise<void> {
  const mount = document.querySelector<HTMLElement>('#app');
  if (!mount) throw new Error('Missing #app mount point.');

  const response = await fetch('./demo-data.json');
  if (!response.ok) {
    throw new Error(`Could not load demo data: HTTP ${response.status}`);
  }
  const source = new JsonAssociationSource(await response.json());

  const explorer = new AssociationExplorer({
    mount,
    source,
    initialWord: 'schedule',
    onWordLookup: (word) => {
      const target = document.getElementById(LOOKUP_ELEMENT_ID);
      if (target) target.textContent = word;
    },
  });

  // Exposed for interactive experimentation in the browser console.
  (window as typeof window & { associationExplorer?: AssociationExplorer }).associationExplorer = explorer;
}

void start().catch((error: unknown) => {
  const mount = document.querySelector<HTMLElement>('#app');
  if (mount) {
    mount.textContent = error instanceof Error ? error.message : String(error);
  }
});
