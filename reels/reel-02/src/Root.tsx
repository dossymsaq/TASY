import React from 'react';
import {Composition} from 'remotion';
import {Reel} from './Reel';
import {DURATION_S, FPS, H, W} from './data';

export const Root: React.FC = () => (
	<Composition id="Reel" component={Reel} durationInFrames={Math.round(DURATION_S * FPS)} fps={FPS} width={W} height={H} />
);
