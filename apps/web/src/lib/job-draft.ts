/** Rozpracované zakázky uložené v prohlížeči (automatické ukládání v JobForm). */
export const JOB_DRAFT_PREFIX = "iremeslo-job-draft:";

/** Smaže všechny koncepty zakázek – při odhlášení, aby na sdíleném počítači nezůstala data zákazníků. */
export function clearJobDrafts() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(JOB_DRAFT_PREFIX)) localStorage.removeItem(k);
    }
  } catch { /* soukromé okno – nic uloženo není */ }
}
