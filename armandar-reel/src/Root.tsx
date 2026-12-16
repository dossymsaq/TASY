import { Composition } from "remotion";
import { FPS, Reel, TOTAL_FRAMES } from "./Reel";
import { D_FPS, D_TOTAL, DemeuReel } from "./DemeuReel";
import { P_FPS, P1_TOTAL, P2_TOTAL, P3_TOTAL, P4_TOTAL, Persona1, Persona2, Persona3, Persona4 } from "./PersonaReel";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="ArmandarReel" component={Reel} durationInFrames={TOTAL_FRAMES} fps={FPS} width={1080} height={1920} />
      <Composition id="DemeuReel" component={DemeuReel} durationInFrames={D_TOTAL} fps={D_FPS} width={1080} height={1920} />
      <Composition id="Persona1" component={Persona1} durationInFrames={P1_TOTAL} fps={P_FPS} width={1080} height={1920} />
      <Composition id="Persona3" component={Persona3} durationInFrames={P3_TOTAL} fps={P_FPS} width={1080} height={1920} />
      <Composition id="Persona4" component={Persona4} durationInFrames={P4_TOTAL} fps={P_FPS} width={1080} height={1920} />
      <Composition id="Persona2" component={Persona2} durationInFrames={P2_TOTAL} fps={P_FPS} width={1080} height={1920} />
    </>
  );
};
