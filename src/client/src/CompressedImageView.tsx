import { useEffect, useRef, useState } from "react";
import { QoS_Profile } from "./gen/proto/robot_pb";
import { useGrpc } from "./GrpcContext";

const messageType = "sensor_msgs/msg/CompressedImage";
const decoder = new TextDecoder();
const jpegSignature = [0xff, 0xd8, 0xff];
const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function decodeFrame(json: Uint8Array): Promise<ImageBitmap> {
  const message = JSON.parse(decoder.decode(json)) as { data?: unknown; format?: unknown };
  const { data, format } = message;
  if (
    !Array.isArray(data) ||
    data.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 255)
  ) {
    throw new Error("画像データが不正です。");
  }
  if (typeof format === "string" && /\bcompressedDepth\b/i.test(format)) {
    throw new Error("compressedDepth 形式には対応していません。");
  }

  const matches = (signature: number[]) => signature.every((byte, index) => data[index] === byte);
  let mimeType: string;
  if (matches(jpegSignature)) {
    mimeType = "image/jpeg";
  } else if (matches(pngSignature)) {
    mimeType = "image/png";
  } else {
    throw new Error("JPEG または PNG の画像データが必要です。");
  }

  return createImageBitmap(new Blob([Uint8Array.from(data)], { type: mimeType }));
}

export default function CompressedImageView({ topic }: { topic: string }) {
  const { client } = useGrpc();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState("画像を待っています。");

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!client || !canvas || !context) return;

    const abort = new AbortController();
    const receive = async () => {
      try {
        const stream = client.subscribe(
          { topic, type: messageType, qos: { profile: QoS_Profile.SENSOR_DATA } },
          { signal: abort.signal },
        );
        for await (const message of stream) {
          if (abort.signal.aborted) return;

          try {
            const frame = await decodeFrame(message.json);
            try {
              if (abort.signal.aborted) return;
              if (canvas.width !== frame.width) canvas.width = frame.width;
              if (canvas.height !== frame.height) canvas.height = frame.height;
              // Replace all pixels so transparent PNGs do not retain the previous frame.
              context.globalCompositeOperation = "copy";
              context.drawImage(frame, 0, 0);
              setStatus("");
            } finally {
              frame.close();
            }
          } catch (error) {
            if (abort.signal.aborted) return;
            setStatus(
              `画像を表示できませんでした。${error instanceof Error ? ` ${error.message}` : ""}`,
            );
          }
        }
        if (!abort.signal.aborted) setStatus("画像の配信が終了しました。");
      } catch (error) {
        if (abort.signal.aborted) return;
        setStatus(`画像の購読に失敗しました。${error instanceof Error ? ` ${error.message}` : ""}`);
      }
    };

    void receive();
    return () => abort.abort();
  }, [client, topic]);

  return (
    <section aria-labelledby="compressed-image-title">
      <h2 id="compressed-image-title">カメラ映像</h2>
      <p>
        <code>{topic}</code>
      </p>
      <canvas
        ref={canvasRef}
        width={0}
        height={0}
        style={{
          display: "block",
          width: "min(80%, 1500px)",
          height: "auto",
          aspectRatio: "16 / 9",
          objectFit: "contain",
          backgroundColor: "#000",
        }}
        role="img"
        aria-label={`${topic} のカメラ映像`}
      />
      <p role="status" hidden={!status}>
        {status}
      </p>
    </section>
  );
}
