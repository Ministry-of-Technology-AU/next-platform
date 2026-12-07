import { redirect } from "next/navigation"
import { getAuthenticatedUser } from "@/lib/auth"
import { BACK_TO_LIST, CommonTimeTitle } from "../_components/common-time-title"
import { CommonTimeWizard } from "../_components/common-time-wizard"

export const dynamic = "force-dynamic"

export default async function NewCommonTimePage() {
    const user = await getAuthenticatedUser()
    if (!user) redirect("/login")

    return (
        <>
            <CommonTimeTitle back={BACK_TO_LIST} subheading="Set it up in four steps. You'll get a link to send to everyone." />
            <CommonTimeWizard me={user.email} />
        </>
    )
}
