import { GrpcProvider } from "./GrpcContext";
import { Testdayo } from "./Test";
import { ControllerProvider } from "./ControllerContext";
import ControllerStatus from "./ControllerStatus";
import CompressedImageView from "./CompressedImageView";

function App() {
  const grpcUrl = import.meta.env.VITE_GRPC_URL;
  if (!grpcUrl) {
    throw new Error("VITE_GRPC_URLが設定されていません");
  }

  return (
    <GrpcProvider url={grpcUrl}>
      <CompressedImageView topic={"/camera/image_raw/compressed"} />
      <ControllerProvider>
        <ControllerStatus />
        <Testdayo />
      </ControllerProvider>
    </GrpcProvider>
  );
}

export default App;
