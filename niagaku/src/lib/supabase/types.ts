import type { Database } from "./database.types";

export type { Database };
type PublicSchema = Database["public"];
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type Business = Tables<"businesses">;
export type MemberRole = PublicSchema["Enums"]["member_role"];
export type PublicBusiness = PublicSchema["Views"]["public_businesses"]["Row"];
