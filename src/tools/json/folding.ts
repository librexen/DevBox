export type JsonFoldStep =
  | { id: "collapse"; label: "全部折叠"; level: 0 }
  | { id: `level-${number}`; label: `展开 ${number} 级`; level: number }
  | { id: "expand"; label: "全部展开"; level: "all" };

const MAX_CONCRETE_LEVEL = 9;

export function createJsonFoldSteps(maxDepth: number): JsonFoldStep[] {
  const concreteLevelCount = Math.min(Math.max(0, maxDepth - 1), MAX_CONCRETE_LEVEL);
  const levelSteps = Array.from({ length: concreteLevelCount }, (_, index) => {
    const level = index + 1;
    return {
      id: `level-${level}` as const,
      label: `展开 ${level} 级` as const,
      level
    };
  });

  return [
    { id: "collapse", label: "全部折叠", level: 0 },
    ...levelSteps,
    { id: "expand", label: "全部展开", level: "all" }
  ];
}
