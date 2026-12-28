import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { ShowcaseScene } from '../engine/renderer/showcaseScene';
import type { CarSpec, GraphicsQuality, TimeOfDay } from '../types';

export interface ShowcaseCanvasHandle {
  setRevVisuals: (
    rpmNorm: number,
    throttle: number,
    boostBar: number,
    flameIntensity: number,
    evActiveExhaust?: boolean
  ) => void;
}

interface ShowcaseCanvasProps {
  car: CarSpec;
  paintHex: string;
  plate: string;
  glbRevision?: number;
  timeOfDay: TimeOfDay;
  graphics: GraphicsQuality;
  offsetXRatio: number;
  offsetYRatio: number;
}

export const ShowcaseCanvas = forwardRef<ShowcaseCanvasHandle, ShowcaseCanvasProps>(
  function ShowcaseCanvas(
    { car, paintHex, plate, glbRevision = 0, timeOfDay, graphics, offsetXRatio, offsetYRatio },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const sceneRef = useRef<ShowcaseScene | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        setRevVisuals(rpmNorm, throttle, boostBar, flameIntensity, evActiveExhaust) {
          sceneRef.current?.setRevVisuals(
            rpmNorm,
            throttle,
            boostBar,
            flameIntensity,
            evActiveExhaust
          );
        },
      }),
      []
    );

    // Mount once and strictly dispose all WebGL resources on unmount (React 19 StrictMode safe)
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new ShowcaseScene({
        container,
        car,
        paintHex,
        plate,
        timeOfDay,
        graphics,
      });
      scene.setViewportOffset(offsetXRatio, offsetYRatio);
      sceneRef.current = scene;

      return () => {
        scene.dispose();
        sceneRef.current = null;
      };
      // Intentionally initialize once per mount; live updates flow through dedicated effects below.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
      sceneRef.current?.setCar(car, paintHex, plate, glbRevision);
    }, [car, paintHex, plate, glbRevision]);

    useEffect(() => {
      sceneRef.current?.setPaint(paintHex);
    }, [paintHex]);

    useEffect(() => {
      sceneRef.current?.setPlate(plate);
    }, [plate]);

    useEffect(() => {
      sceneRef.current?.setTimeOfDay(timeOfDay);
    }, [timeOfDay]);

    useEffect(() => {
      sceneRef.current?.applyGraphics(graphics);
    }, [graphics]);

    useEffect(() => {
      sceneRef.current?.setViewportOffset(offsetXRatio, offsetYRatio);
    }, [offsetXRatio, offsetYRatio]);

    return (
      <div
        ref={containerRef}
        className="fixed inset-0 h-full w-full touch-lock"
        aria-label="Interactive 3D Car Showcase"
      />
    );
  }
);
