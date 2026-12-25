import { useMemo } from "react";
import { dayiArt, type DayiPose } from "../reactions/reactionArt";
import "./dayi.css";

export function Dayi({ pose, size }: { pose: DayiPose; size: number }) {
  const html = useMemo(() => dayiArt(pose), [pose]);
  return <span aria-hidden="true" className="dy-box" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: html }} />;
}
