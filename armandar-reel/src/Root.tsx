import { Composition } from "remotion";
import { FPS, Reel, TOTAL_FRAMES } from "./Reel";
import { D_FPS, D_TOTAL, DemeuReel } from "./DemeuReel";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="ArmandarReel" component={Reel} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1080} height={1920} />
      <Composition id="DemeuReel" component={DemeuReel} durationInFrames={D_TOTAL} fps={D_FPS} width={1080} height={1920} />
    </>
  );
};
