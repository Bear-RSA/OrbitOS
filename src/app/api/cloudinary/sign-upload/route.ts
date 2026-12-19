import { NextRequest, NextResponse } from "next/server";
import { cloudinary } from "@/lib/cloudinary";
import { adminAuth } from "@/lib/firebase/admin";
import { verifyProjectAccess } from "@/lib/auth/permissions";
import { projectAssetFolder } from "@/lib/projects/asset-path";

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const idToken = authHeader.split("Bearer ")[1];
    const decodedToken = await adminAuth.verifyIdToken(idToken);
    const uid = decodedToken.uid;

    // Any folder the browser names is ignored: uploads go into the project's own.
    const { projectId, type } = await req.json();

    if (typeof projectId !== "string" || !/^[\w-]{1,128}$/.test(projectId)) {
      return NextResponse.json({ error: "Project ID is required" }, { status: 400 });
    }

    // Verify user has access to this project
    const { hasAccess, error } = await verifyProjectAccess(uid, projectId);
    if (!hasAccess) {
      return NextResponse.json({ error }, { status: 403 });
    }

    const timestamp = Math.round(new Date().getTime() / 1000);
    const uploadFolder = projectAssetFolder(projectId);
    
    // Generate signature for signed upload
    const paramsToSign = {
      timestamp,
      folder: uploadFolder,
    };

    const signature = cloudinary.utils.api_sign_request(
      paramsToSign,
      process.env.CLOUDINARY_API_SECRET!
    );

    // Determine resource_type: image/ and video/ MIME types use native
    // Cloudinary types; everything else (PDFs, archives, docs, code,
    // unknown extensions) is uploaded as "raw" to prevent rejection.
    let resource_type = "raw";
    if (typeof type === "string") {
      if (type.startsWith("image/")) {
        resource_type = "image";
      } else if (type.startsWith("video/")) {
        resource_type = "video";
      }
    }

    return NextResponse.json({
      timestamp,
      signature,
      apiKey: process.env.CLOUDINARY_API_KEY,
      cloudName: process.env.CLOUDINARY_CLOUD_NAME,
      folder: uploadFolder,
      resource_type,
    });
  } catch (error) {
    console.error("Error generating Cloudinary signature:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
