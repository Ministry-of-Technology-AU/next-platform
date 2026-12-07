import { NextRequest, NextResponse } from "next/server";
import { strapiGet } from "@/lib/apis/strapi";
import timetableData from "@/data/timetable-planner.json";

interface RawCourseData {
  courseCode: string;
  courseTitle: string;
  faculty: string;
  classCounts: number;
  classDetails: string[];
  semester: string;
  year: string;
  description?: string;
  prerequisites?: any[];
  credits?: number;
}

interface TimeSlot {
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';
  slot: string;
}

interface Course {
  id: string;
  code: string;
  name: string;
  professor: string;
  department: string;
  location: string;
  description: string;
  prerequisites: string[];
  credits?: number;
  timeSlots: TimeSlot[];
  hasSaturday: boolean;
}

function parseTimeSlots(classDetails: string[]): TimeSlot[] {
  const timeSlots: TimeSlot[] = [];

  if (!classDetails || classDetails.length === 0) {
    return timeSlots;
  }

  // Parse the classDetails string format: "Thursday-15:00-16:30 ( AC-03-LR-003 ) Tuesday-15:00-16:30 ( AC-03-LR-003 )"
  const classString = classDetails[0];
  const dayTimePattern = /(\w+)-(\d{2}:\d{2})-(\d{2}:\d{2})/g;
  let match;

  while ((match = dayTimePattern.exec(classString)) !== null) {
    const [, day, startTime, endTime] = match;

    // Convert 24-hour format to 12-hour format
    const formatTime = (time: string) => {
      const [hours, minutes] = time.split(':');
      const hour = parseInt(hours);
      const ampm = hour >= 12 ? 'pm' : 'am';
      const hour12 = hour % 12 || 12;
      return `${hour12}:${minutes}${ampm}`;
    };

    const formattedSlot = `${formatTime(startTime)}-${formatTime(endTime)}`;

    // Map day names and validate
    const dayMap: { [key: string]: TimeSlot['day'] } = {
      'Monday': 'Monday',
      'Tuesday': 'Tuesday',
      'Wednesday': 'Wednesday',
      'Thursday': 'Thursday',
      'Friday': 'Friday',
      'Saturday': 'Saturday'
    };

    if (dayMap[day]) {
      timeSlots.push({
        day: dayMap[day],
        slot: formattedSlot
      });
    }
  }

  return timeSlots;
}

function parseLocation(classDetails: string[]): string {
  if (!classDetails || classDetails.length === 0) {
    return 'TBA';
  }

  // Extract location from classDetails: "Thursday-15:00-16:30 ( AC-03-LR-003 )"
  const classString = classDetails[0];
  const locationPattern = /\(\s*([^)]+)\s*\)/g;
  const locations: string[] = [];
  let match;

  while ((match = locationPattern.exec(classString)) !== null) {
    const location = match[1].trim();
    if (location && !locations.includes(location)) {
      locations.push(location);
    }
  }

  return locations.length > 0 ? locations.join(', ') : 'TBA';
}

function getDepartmentFromCourseCode(courseCode: string): string {
  // Extract department from course code (e.g., "CS-101" -> "Computer Science")
  const prefix = courseCode.split('-')[0];

  const departmentMap: { [key: string]: string } = {
    'CS': 'Computer Science',
    'MATH': 'Mathematics',
    'PHY': 'Physics',
    'PHIL': 'Philosophy',
    'ENG': 'English',
    'ENT': 'Entrepreneurship',
    'HIST': 'History',
    'ECO': 'Economics',
    'BIO': 'Biology',
    'CHEM': 'Chemistry',
    'MAT': 'Mathematics',
    'POL': 'Political Science',
    'PSY': 'Psychology',
    'FC': 'Foundation Course',
    'YIF': 'Young India Fellowship'
  };

  return departmentMap[prefix] || 'General Studies';
}

async function fetchSemesterPlannerData(): Promise<any[]> {
  try {
    const response = await strapiGet('/semester-planner-sync');

    // Log the structure of the response to diagnose structural mismatch
    console.log('[Semester Planner Sync] Raw response structure:', {
      hasResponse: !!response,
      keys: response ? Object.keys(response) : [],
      hasData: !!response?.data,
      dataKeys: response?.data ? Object.keys(response.data) : [],
      hasAttributes: !!response?.data?.attributes,
      attributesKeys: response?.data?.attributes ? Object.keys(response.data.attributes) : []
    });

    // Support both wrapped (data.attributes.current) and flat (data.current or current) structures
    const data = response?.data?.attributes ?? response?.data ?? response;
    const current = data?.current;

    if (!current) {
      console.warn('[Semester Planner Sync] Invalid Strapi response structure (missing "current" property), falling back to local JSON');
      return timetableData as any[];
    }

    console.log('[Semester Planner Sync] Successfully fetched semester planner data from Strapi');
    return current;
  } catch (error) {
    console.warn('[Semester Planner Sync] Error fetching semester planner data from Strapi, falling back to local JSON:', error instanceof Error ? error.message : error);
    return timetableData as any[];
  }
}

function getLastSyncInfo(timetableData: any[]): { date: string; time: string } {
  const metadata = timetableData[0] as any;
  return {
    date: metadata.dateLastFetched || 'Unknown',
    time: metadata.timeLastFetched || 'Unknown'
  };
}

async function fetchCourses(): Promise<RawCourseData[]> {
  const timetableData = await fetchSemesterPlannerData();

  // Skip the first element which contains metadata and filter out non-course entries
  return timetableData.slice(1).filter((item: any) =>
    item.courseCode && item.courseTitle && typeof item.faculty !== 'undefined'
  ) as RawCourseData[];
}

function parsePrerequisites(prerequisites: any[]): string[] {
  if (!prerequisites || !Array.isArray(prerequisites)) {
    return [];
  }

  const parsedPrereqs: string[] = [];

  prerequisites.forEach(prereqGroup => {
    if (prereqGroup && prereqGroup.RequiredCourses) {
      // Split the RequiredCourses string by commas and clean up
      const courses = prereqGroup.RequiredCourses.split(',').map((course: string) => {
        return course.trim().replace(/\s+/g, ' ');
      }).filter((course: string) => course.length > 0);

      parsedPrereqs.push(...courses);
    }
  });

  // Remove duplicates and return
  return [...new Set(parsedPrereqs)];
}

async function formatCourses(): Promise<Course[]> {
  const rawCourses = await fetchCourses();

  return rawCourses.map((course) => {
    const timeSlots = parseTimeSlots(course.classDetails);
    const location = parseLocation(course.classDetails);
    const hasSaturday = timeSlots.some(slot => slot.day === 'Saturday');

    // Parse prerequisites using the new function
    const prerequisites = parsePrerequisites(course.prerequisites || []);

    return {
      id: course.courseCode,
      code: course.courseCode,
      name: course.courseTitle,
      professor: course.faculty?.replace('@ashoka.edu.in', '').replace(/\./g, ' ').split(' ').map(word =>
        word.charAt(0).toUpperCase() + word.slice(1)
      ).join(' ') || 'TBA',
      department: getDepartmentFromCourseCode(course.courseCode),
      location,
      description: course.description || 'No description available',
      prerequisites,
      ...(typeof course.credits === 'number' ? { credits: course.credits } : {}),
      timeSlots,
      hasSaturday
    } as Course;
  }).filter(course => course.timeSlots.length > 0); // Only include courses with valid time slots
}


export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { draftName, courses, userEmail } = body;

    // Validate required fields
    if (!draftName || !courses || !Array.isArray(courses)) {
      return NextResponse.json(
        { success: false, error: 'Draft name and courses array are required' },
        { status: 400 }
      );
    }

    // Extract only the necessary fields for saving
    const draftData = {
      name: draftName,
      courses: courses.map((course: any) => ({
        code: course.code,
        name: course.name,
        timeSlots: course.timeSlots
      })),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    // TODO: Implement user identification (from session/auth)
    // For now, using userEmail from request body as placeholder

    try {
      // TODO: Replace with actual user identification logic
      // Step 1: Get user by email (you'll need to implement this based on your auth system)
      /*
      const userResponse = await strapiGet({
        path: "users",
        params: {
          filters: {
            email: userEmail // or get from session/auth
          }
        }
      });

      if (!userResponse.data || userResponse.data.length === 0) {
        return NextResponse.json(
          { success: false, error: 'User not found' },
          { status: 404 }
        );
      }

      const user = userResponse.data[0];
      
      // Step 2: Get current sem planner drafts
      const currentDrafts = user.attributes?.semPlannerDrafts || [];
      
      // Step 3: Append new draft
      const updatedDrafts = [...currentDrafts, draftData];
      
      // Step 4: Update user with new drafts array
      await strapiPut({
        path: `users/${user.id}`,
        data: {
          semPlannerDrafts: updatedDrafts
        }
      });
      */

      // Placeholder response - replace with actual Strapi implementation
      platform.log('Draft data to save:', draftData);
      platform.log('User email (if provided):', userEmail);

      return NextResponse.json({
        success: true,
        message: 'Draft saved successfully (placeholder implementation)',
        data: draftData
      });

    } catch (strapiError) {
      console.error('Strapi error:', strapiError);
      return NextResponse.json(
        { success: false, error: 'Failed to save draft to user profile' },
        { status: 500 }
      );
    }

  } catch (error) {
    console.error('Error saving draft:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to save draft' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get('action');

    // Handle OAuth URL generation
    if (action === 'oauth-url') {
      const clientId = process.env.AUTH_CLIENT_ID; // The platform's one OAuth client, same as sign-in.
      const redirectUri = process.env.CALENDAR_CALLBACK_URL;

      if (!clientId || !redirectUri) {
        return NextResponse.json(
          { error: 'OAuth configuration missing' },
          { status: 500 }
        );
      }

      const scope = 'https://www.googleapis.com/auth/calendar.events';

      // Build OAuth URL
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', scope);
      authUrl.searchParams.set('access_type', 'offline');
      authUrl.searchParams.set('prompt', 'consent');

      return NextResponse.json({ authUrl: authUrl.toString() });
    }

    // Default: fetch courses
    const timetableData = await fetchSemesterPlannerData();
    const courses = await formatCourses();
    const syncInfo = getLastSyncInfo(timetableData);

    return NextResponse.json({
      success: true,
      data: {
        courses,
        syncInfo
      }
    });
  } catch (error) {
    console.error('Error in GET handler:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to process request' },
      { status: 500 }
    );
  }
}