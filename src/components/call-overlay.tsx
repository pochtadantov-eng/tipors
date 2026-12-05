"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, X } from "lucide-react";
import { cn } from "@/lib/utils";

type CallRole = "caller" | "callee";

export type ActiveCall = {
  id: string;
  peerName: string;
  role: CallRole;
  status: "ringing" | "active";
};

type Props = {
  token: string | null;
  call: ActiveCall | null;
  incoming: {
    id: string;
    peerName: string;
  } | null;
  onAcceptIncoming: () => void;
  onRejectIncoming: () => void;
  onHangup: () => void;
  onCallEnded: () => void;
};

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

function authHeaders(token: string | null, json = false) {
  const headers = new Headers();
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (json) headers.set("content-type", "application/json");
  return headers;
}

const fetchOpts = { credentials: "include" as const, cache: "no-store" as const };

export function CallOverlay({
  token,
  call,
  incoming,
  onAcceptIncoming,
  onRejectIncoming,
  onHangup,
  onCallEnded,
}: Props) {
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const signalCursorRef = useRef<string | null>(null);
  const makingOfferRef = useRef(false);
  const [muted, setMuted] = useState(false);
  const [statusText, setStatusText] = useState("Соединение…");
  const [error, setError] = useState<string | null>(null);

  const cleanupMedia = useCallback(() => {
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    signalCursorRef.current = null;
    makingOfferRef.current = false;
  }, []);

  const postSignal = useCallback(
    async (callId: string, kind: "offer" | "answer" | "ice", payload: object) => {
      await fetch(`/api/calls/${callId}/signals`, {
        method: "POST",
        ...fetchOpts,
        headers: authHeaders(token, true),
        body: JSON.stringify({ kind, payload }),
      });
    },
    [token],
  );

  const ensurePc = useCallback(
    async (callId: string, role: CallRole) => {
      if (pcRef.current) return pcRef.current;

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });
      localStreamRef.current = stream;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcRef.current = pc;
      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          void postSignal(callId, "ice", {
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (ev) => {
        const remote = ev.streams[0];
        if (remoteAudioRef.current && remote) {
          remoteAudioRef.current.srcObject = remote;
          void remoteAudioRef.current.play().catch(() => undefined);
        }
        setStatusText("Разговор");
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === "connected") setStatusText("Разговор");
        if (state === "failed" || state === "disconnected") {
          setStatusText("Связь прервалась");
        }
        if (state === "closed") onCallEnded();
      };

      if (role === "caller") {
        makingOfferRef.current = true;
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await postSignal(callId, "offer", {
          sdp: pc.localDescription,
        });
        makingOfferRef.current = false;
        setStatusText("Вызов…");
      }

      return pc;
    },
    [onCallEnded, postSignal],
  );

  // Drive WebRTC while a call is active / ringing as caller.
  useEffect(() => {
    if (!call) {
      cleanupMedia();
      return;
    }

    let cancelled = false;
    setError(null);
    setStatusText(call.role === "caller" ? "Вызов…" : "Соединение…");

    (async () => {
      try {
        if (call.status === "active" || call.role === "caller") {
          await ensurePc(call.id, call.role);
        }
      } catch {
        if (!cancelled) {
          setError("Нет доступа к микрофону");
          setStatusText("Ошибка");
        }
      }
    })();

    const timer = setInterval(() => {
      void (async () => {
        try {
          const after = signalCursorRef.current
            ? `?after=${encodeURIComponent(signalCursorRef.current)}`
            : "";
          const res = await fetch(`/api/calls/${call.id}/signals${after}`, {
            ...fetchOpts,
            headers: authHeaders(token),
          });
          if (!res.ok) return;
          const data = (await res.json()) as {
            status: string;
            signals: Array<{
              id: string;
              kind: string;
              payload: Record<string, unknown>;
              createdAt: string;
            }>;
          };

          if (["ended", "rejected", "missed"].includes(data.status)) {
            cleanupMedia();
            onCallEnded();
            return;
          }

          if (data.status === "active" && call.role === "caller") {
            setStatusText((prev) =>
              prev === "Вызов…" ? "Соединение…" : prev,
            );
          }

          const pc =
            data.signals.length > 0
              ? await ensurePc(call.id, call.role)
              : pcRef.current;
          if (!pc) return;

          for (const signal of data.signals) {
            signalCursorRef.current = signal.createdAt;
            if (signal.kind === "hangup") {
              cleanupMedia();
              onCallEnded();
              return;
            }
            if (signal.kind === "offer" && call.role === "callee") {
              const sdp = signal.payload.sdp as RTCSessionDescriptionInit;
              await pc.setRemoteDescription(sdp);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await postSignal(call.id, "answer", {
                sdp: pc.localDescription,
              });
              setStatusText("Разговор");
            }
            if (signal.kind === "answer" && call.role === "caller") {
              if (!pc.currentRemoteDescription) {
                const sdp = signal.payload.sdp as RTCSessionDescriptionInit;
                await pc.setRemoteDescription(sdp);
              }
              setStatusText("Разговор");
            }
            if (signal.kind === "ice") {
              const candidate = signal.payload.candidate as RTCIceCandidateInit;
              try {
                await pc.addIceCandidate(candidate);
              } catch {
                /* remote desc may not be ready yet */
              }
            }
          }
        } catch {
          /* transient */
        }
      })();
    }, 700);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [call, cleanupMedia, ensurePc, onCallEnded, postSignal, token]);

  useEffect(() => {
    return () => cleanupMedia();
  }, [cleanupMedia]);

  function toggleMute() {
    const next = !muted;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
  }

  if (!call && !incoming) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1a1230]/72 p-6 backdrop-blur-sm">
      <audio ref={remoteAudioRef} autoPlay playsInline />
      <div className="w-full max-w-sm rounded-[32px] bg-[linear-gradient(160deg,#f7f2ff,#e8fff6)] p-6 text-center shadow-2xl">
        {incoming && !call ? (
          <>
            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-[linear-gradient(145deg,#c4b0ff,#8ee6c4)] text-2xl font-semibold text-white">
              {incoming.peerName.slice(0, 2).toUpperCase()}
            </div>
            <h2 className="font-[family-name:var(--font-display)] text-3xl text-[#5b3f9a]">
              Входящий звонок
            </h2>
            <p className="mt-2 text-[#6f6587]">{incoming.peerName}</p>
            <div className="mt-8 flex justify-center gap-6">
              <button
                type="button"
                onClick={onRejectIncoming}
                className="flex h-16 w-16 items-center justify-center rounded-full bg-[#ff6b7a] text-white"
                aria-label="Отклонить"
              >
                <PhoneOff className="h-7 w-7" />
              </button>
              <button
                type="button"
                onClick={onAcceptIncoming}
                className="flex h-16 w-16 items-center justify-center rounded-full bg-[#3dcf8e] text-white"
                aria-label="Ответить"
              >
                <Phone className="h-7 w-7" />
              </button>
            </div>
          </>
        ) : call ? (
          <>
            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-[linear-gradient(145deg,#c4b0ff,#8ee6c4)] text-2xl font-semibold text-white">
              {call.peerName.slice(0, 2).toUpperCase()}
            </div>
            <h2 className="font-[family-name:var(--font-display)] text-3xl text-[#5b3f9a]">
              {call.peerName}
            </h2>
            <p className="mt-2 text-[#6f6587]">{statusText}</p>
            {error ? <p className="mt-2 text-sm text-[#c4475a]">{error}</p> : null}
            <div className="mt-8 flex justify-center gap-4">
              <button
                type="button"
                onClick={toggleMute}
                className={cn(
                  "flex h-14 w-14 items-center justify-center rounded-full text-white",
                  muted ? "bg-[#8a819e]" : "bg-[#7a5bbf]",
                )}
                aria-label={muted ? "Включить микрофон" : "Выключить микрофон"}
              >
                {muted ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
              </button>
              <button
                type="button"
                onClick={onHangup}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-[#ff6b7a] text-white"
                aria-label="Завершить"
              >
                <PhoneOff className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={onHangup}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-white/70 text-[#5b3f9a]"
                aria-label="Закрыть"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
