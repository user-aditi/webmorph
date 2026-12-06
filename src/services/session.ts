import { requireUniversityRole } from "./university-access";
export async function requireUser(request: Request) {
  return (await requireUniversityRole(request.headers, "student")).user;
}
