import { smsConfigured } from "@/lib/sms";

export async function GET() {
  return Response.json({
    smsConfigured: smsConfigured(),
  });
}
