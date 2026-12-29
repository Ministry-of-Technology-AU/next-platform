import axios from "axios";
import { strapiGet, strapiPost } from "@/lib/apis/strapi";
import { getAuthenticatedUser } from "@/lib/auth";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  platform.log('Course ID from params:', id);

  if (!id) {
    return Response.json({ error: "Course ID is required" }, { status: 400 });
  }

  try {
    const data = await strapiGet(`/courses/${id}`, {
      fields: ["courseCode", "courseTitle", "semester", "year"],
      populate: ["faculties", "course_reviews", "reviews"],
    });

    return Response.json(data);
  } catch (error) {
    console.error('Error fetching course by ID:', error);
    return Response.json({ error: 'Failed to fetch course' }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    platform.log('Submitting review for course ID:', id);

    if (!id) {
      return Response.json({ error: "Course ID is required" }, { status: 400 });
    }

    const user = await getAuthenticatedUser();
    if (!user) {
      return Response.json(
        { success: false, error: "Sign in to continue" },
        { status: 401 }
      );
    }

    const json = await request.json();
    platform.log("Received review data:", json);

    // Validate required fields
    if (!json.data || !json.data.course) {
      console.error("Missing required fields:", json);
      return Response.json(
        { success: false, error: "Missing required fields" },
        { status: 400 }
      );
    }

    // Ensure the course ID in the data matches the URL parameter
    if (parseInt(json.data.course, 10) !== parseInt(id, 10)) {
      return Response.json(
        { success: false, error: "Course ID mismatch" },
        { status: 400 }
      );
    }

    // Strip any client-supplied author; only attach session user when not anonymous.
    const { author: _ignoredAuthor, ...reviewData } = json.data as Record<string, unknown>;
    const isAnonymous = json.isAnonymous !== false;

    if (!isAnonymous) {
      if (user.uid === null) {
        return Response.json(
          { success: false, error: "Could not identify your account for a named review" },
          { status: 400 }
        );
      }
      reviewData.author = user.uid;
    }

    // Forward the request to Strapi
    platform.log("Sending review to Strapi...");
    const response = await strapiPost("/reviews", { data: reviewData });
    platform.log("Strapi response:", response);

    return Response.json({ success: true, data: response });
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status ?? 500;
      const strapiError = error.response?.data?.error as
        | { message?: string; details?: unknown }
        | undefined;
      const message = strapiError?.message ?? error.message;
      platform.error("Strapi rejected review submission:", {
        status,
        message,
        details: strapiError?.details,
      });
      return Response.json(
        { success: false, error: message },
        { status }
      );
    }

    platform.error("Error submitting review:", error);

    if (error instanceof Error) {
      return Response.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return Response.json(
      { success: false, error: "Unknown error occurred" },
      { status: 500 }
    );
  }
}