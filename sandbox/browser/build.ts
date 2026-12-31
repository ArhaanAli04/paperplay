/** How the worker is built, for every page that uses it. As one file it needs to load nothing, so it may load nothing. */
export const worker = {
  format: "es",
  rolldownOptions: { output: { codeSplitting: false, entryFileNames: "assets/sandbox-[hash].js" } },
} as const;
