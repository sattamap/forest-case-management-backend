
interface ImgBBResponse {
  success: boolean;
  data?: {
    id: string;
    url: string;
    display_url: string;
    delete_url: string;
  };
  error?: {
    message?: string;
  };
}

export interface UploadedSignature {
  imageUrl: string;
  imageId: string;
  deleteUrl: string;
}

export const uploadSignatureToImgBB = async (
  imageBuffer: Buffer
): Promise<UploadedSignature> => {
  const apiKey = process.env.IMGBB_API_KEY;

  if (!apiKey) {
    throw new Error("ImgBB API key is not configured.");
  }

  const base64Image = imageBuffer.toString("base64");

  const formData = new URLSearchParams();
  formData.append("image", base64Image);

  const endpoint = new URL("https://api.imgbb.com/1/upload");
  endpoint.searchParams.set("key", apiKey);

  const response = await fetch(endpoint.toString(), {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: formData,
  });

  const result = (await response.json()) as ImgBBResponse;

  if (!response.ok || !result.success || !result.data) {
    throw new Error(
      result.error?.message || "Unable to upload signature image to ImgBB."
    );
  }

  return {
    imageUrl: result.data.display_url || result.data.url,
    imageId: result.data.id,
    deleteUrl: result.data.delete_url,
  };
};
