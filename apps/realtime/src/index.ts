/** Cloudflare DO placeholders for the Socket.IO serverless adapter. */
export interface Env { ENGINE_ACTOR: DurableObjectNamespace; SOCKET_ACTOR: DurableObjectNamespace; }
export class EngineActor implements DurableObject {
  constructor(private readonly state: DurableObjectState, private readonly env: Env) {}
  async fetch(): Promise<Response> { return Response.json({ error: "Socket.IO EngineActor adapter not wired yet" }, { status: 501 }); }
}
export class SocketActor implements DurableObject {
  constructor(private readonly state: DurableObjectState, private readonly env: Env) {}
  async fetch(): Promise<Response> { return Response.json({ error: "Socket.IO SocketActor adapter not wired yet" }, { status: 501 }); }
}
export default { fetch(): Response { return Response.json({ service: "arcade-realtime", status: "scaffolded" }); } } satisfies ExportedHandler<Env>;
