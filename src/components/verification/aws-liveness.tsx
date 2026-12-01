"use client";
import { FaceLivenessDetectorCore } from "@aws-amplify/ui-react-liveness";
import "@aws-amplify/ui-react/styles.css";

type Props = {
  sessionId: string;
  config: {
    region: string;
    credentials: {
      accessKeyId: string;
      secretAccessKey: string;
      sessionToken: string;
      expiration: string;
    };
  };
  onComplete: () => void;
  onError: (message: string) => void;
};

/**
 * AWS Rekognition Face Liveness. Uses short-lived, narrowly scoped credentials minted by the
 * server (StartFaceLivenessSession only). Requires real-device testing before launch.
 */
export function AwsLiveness({ sessionId, config, onComplete, onError }: Props) {
  return (
    <div className="overflow-hidden rounded-[22px]">
      <FaceLivenessDetectorCore
        sessionId={sessionId}
        region={config.region}
        onAnalysisComplete={async () => onComplete()}
        onError={(e) =>
          onError(
            e.state === "CAMERA_ACCESS_ERROR"
              ? "Camera access was denied. Allow it in your browser settings and retry."
              : "The live check couldn't finish. Please retry.",
          )
        }
        config={{
          credentialProvider: async () => ({
            accessKeyId: config.credentials.accessKeyId,
            secretAccessKey: config.credentials.secretAccessKey,
            sessionToken: config.credentials.sessionToken,
            expiration: new Date(config.credentials.expiration),
          }),
        }}
      />
    </div>
  );
}
