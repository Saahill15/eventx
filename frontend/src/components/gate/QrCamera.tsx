"use client";

import { useEffect, useRef } from "react";
import jsQR from "jsqr";

/** Reads QR codes from the back camera. Decoding happens on the phone, so it works on iPhone and without internet. */
export function QrCamera({ onCode, onError }: { onCode: (code: string) => void; onError: (message: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const handlers = useRef({ onCode, onError });
  handlers.current = { onCode, onError };

  useEffect(() => {
    let stream: MediaStream | null = null; let timer = 0; let stopped = false; let last = ""; let seen = 0;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const read = () => {
      const v = video.current;
      if (!v || !context || v.readyState < v.HAVE_CURRENT_DATA || !v.videoWidth) return;
      const scale = Math.min(1, 640 / v.videoWidth);
      canvas.width = Math.round(v.videoWidth * scale); canvas.height = Math.round(v.videoHeight * scale);
      context.drawImage(v, 0, 0, canvas.width, canvas.height);
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      const found = jsQR(image.data, image.width, image.height, { inversionAttempts: "dontInvert" })?.data;
      if (!found) return;
      // A pass held in front of the camera counts once, until it has been away for a few seconds
      const now = Date.now();
      const repeat = found === last && now - seen < 4000;
      last = found; seen = now;
      if (!repeat) handlers.current.onCode(found);
    };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (stopped || !video.current) { stream.getTracks().forEach((t) => t.stop()); return; }
        video.current.srcObject = stream;
        await video.current.play();
        timer = window.setInterval(read, 200);
      } catch {
        if (!stopped) handlers.current.onError("Could not use the camera. Allow camera access (the page must be on https), or type the code instead.");
      }
    })();
    return () => { stopped = true; window.clearInterval(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  return <video ref={video} muted playsInline className="aspect-video w-full rounded-2xl bg-black object-cover" />;
}
