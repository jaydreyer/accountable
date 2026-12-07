import { stageColor, useStages } from "../api/stages";

export function StageChip({ stage }: { stage: string }) {
  const { label } = useStages();
  const color = stageColor(stage);
  return (
    <span className="chip" style={{ background: color.bg, color: color.fg }}>
      {label(stage)}
    </span>
  );
}

export function StageDot({ stage }: { stage: string }) {
  return <span className="dot" style={{ background: stageColor(stage).fill }} aria-hidden="true" />;
}
