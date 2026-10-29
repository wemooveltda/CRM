import { redirect } from "next/navigation";

import { HOME_PATH } from "@/features/auth/lib/routes";

export default function Home() {
  redirect(HOME_PATH);
}
