"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";

import type { AvatarLook } from "@/lib/office/avatar";
import type { OfficeSpot } from "@/lib/office/spots";
import type { WorldPlan } from "@/lib/office/world-plan";

import type { OfficeScene, SceneCallbacks, SceneLook, ScenePerson } from "./world/scene";

/* ------------------------------------------------------------------ */
/*  The 3D office, as a React component                                */
/*                                                                     */
/*  Owns the canvas and the layer of name tags, and hands the plan,    */
/*  the people and the look to the scene whenever they change. The     */
/*  scene itself (`./world/scene`, three.js and all) is loaded only in */
/*  the browser and only on this page. The page drives it through      */
/*  `sceneRef`: zoom, sit, walk over to someone.                       */
/* ------------------------------------------------------------------ */

export function OfficeWorld({
  plan,
  people,
  look,
  viewerId,
  viewerLook,
  spots,
  sceneRef,
  callbacks,
}: {
  plan: WorldPlan;
  people: Map<string, ScenePerson>;
  look: SceneLook;
  viewerId: string;
  /** Your look while you edit it, shown before it is saved. */
  viewerLook: AvatarLook | null;
  /** Where everyone has walked to, as they share it. */
  spots: Map<string, OfficeSpot>;
  sceneRef: MutableRefObject<OfficeScene | null>;
  callbacks: SceneCallbacks;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const labels = labelsRef.current;
    if (!canvas || !labels) return;
    let scene: OfficeScene | null = null;
    let cancelled = false;
    import("./world/scene")
      .then(({ createOfficeScene }) => {
        if (cancelled) return;
        try {
          scene = createOfficeScene(canvas, labels, viewerId, {
            onSelectPerson: (id) => callbacksRef.current.onSelectPerson(id),
            onSelectSeat: (id) => callbacksRef.current.onSelectSeat(id),
            onSeatState: (state) => callbacksRef.current.onSeatState(state),
            onNotice: (message) => callbacksRef.current.onNotice(message),
            onComputer: (computer) => callbacksRef.current.onComputer(computer),
            onMove: (spot) => callbacksRef.current.onMove?.(spot),
          });
          sceneRef.current = scene;
          setReady(true);
        } catch (err) {
          console.error("[Office] Could not start the 3D office:", err);
          setFailed(true);
        }
      })
      .catch((err) => {
        console.error("[Office] Could not load the 3D office:", err);
        setFailed(true);
      });
    return () => {
      cancelled = true;
      scene?.dispose();
      sceneRef.current = null;
      setReady(false);
    };
  }, [viewerId, sceneRef]);

  useEffect(() => {
    if (ready) sceneRef.current?.update(plan, people, look);
  }, [ready, plan, people, look, sceneRef]);

  useEffect(() => {
    if (ready && viewerLook) sceneRef.current?.setViewerLook(viewerLook);
  }, [ready, viewerLook, sceneRef]);

  useEffect(() => {
    if (ready) sceneRef.current?.setSpots(spots);
  }, [ready, spots, sceneRef]);

  return (
    <div className="absolute inset-0">
      <canvas ref={canvasRef} className="block cursor-crosshair touch-none" aria-label="The office in 3D. Click the floor to walk, a chair to sit, a person to see them." />
      <div ref={labelsRef} className="pointer-events-none absolute inset-0 overflow-hidden" />
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center p-8 text-center">
          <p className="max-w-sm text-[13px] text-white/80">
            This browser can&apos;t draw the 3D office. Turn on hardware acceleration, or open Team below to see who&apos;s in.
          </p>
        </div>
      )}
    </div>
  );
}
