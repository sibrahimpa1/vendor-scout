// Which outside services have a key on the server. The demo runs with none of them:
// a key switches the matching step from simulated to real.

export interface Integration {
  key: string;
  name: string;
  role: string;
  env: string[];
}

export const INTEGRATIONS: Integration[] = [
  { key: "places", name: "Google Places", role: "Finds businesses near the location, with phone and hours", env: ["GOOGLE_PLACES_API_KEY"] },
  { key: "voice", name: "ElevenLabs Agents", role: "The voice: listens, speaks and follows the call script", env: ["ELEVENLABS_API_KEY", "ELEVENLABS_AGENT_ID", "ELEVENLABS_PHONE_NUMBER_ID"] },
  { key: "phone", name: "Twilio number", role: "The phone line vendors see and call back", env: ["ELEVENLABS_PHONE_NUMBER_ID"] },
  { key: "llm", name: "Claude API", role: "Turns each transcript into table values with a quote for each", env: ["ANTHROPIC_API_KEY"] },
  { key: "webhook", name: "Call webhook", role: "Receives each finished call, signed so it cannot be faked", env: ["ELEVENLABS_WEBHOOK_SECRET"] },
];

export function isSet(names: string[], env: Record<string, string | undefined> = process.env): boolean {
  return names.every((n) => Boolean(env[n]?.trim()));
}

export function integrationStatus(env: Record<string, string | undefined> = process.env) {
  return INTEGRATIONS.map((i) => ({ key: i.key, name: i.name, role: i.role, connected: isSet(i.env, env) }));
}
