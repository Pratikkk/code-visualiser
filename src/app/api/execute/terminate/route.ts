// ---------------------------------------------------------------------------
export const dynamic = "force-static";
// Terminate Execution API
// Stops a running execution
// ---------------------------------------------------------------------------

import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json() as { traceId: string };
    
    if (!body.traceId) {
      return NextResponse.json(
        { error: "Missing traceId" },
        { status: 400 }
      );
    }

    // In a real implementation, this would:
    // 1. Look up the running process by traceId
    // 2. Send SIGTERM/SIGKILL to the process
    // 3. Clean up resources
    
    // For now, we just acknowledge the request
    // The actual termination would be handled by the execution handler
    // which should check for cancellation signals
    
    return NextResponse.json({ 
      success: true, 
      traceId: body.traceId,
      message: "Termination requested" 
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to terminate" },
      { status: 500 }
    );
  }
}