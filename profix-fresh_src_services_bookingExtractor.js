import Anthropic from "@anthropic-ai/sdk";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function extractBookingData(text, existingState = {}) {
  try {
    const response = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 300,
      system: `Je bent een data-extractie assistent. Analyseer de Nederlandse zin en extraheer relevante afspraakgegevens.
      
Retourneer ALLEEN een geldig JSON object met deze velden (laat velden weg die niet worden vermeld):
{
  "service": "string",
  "issue": "string",
  "name": "string",
  "address": "string",
  "preferredDate": "string",
  "preferredTime": "string"
}

Retourneer alleen het JSON object, geen uitleg.`,
      messages: [{ role: "user", content: `Zin: "${text}"\n\nBestaande gegevens: ${JSON.stringify(existingState)}` }],
    });

    const raw = response.content[0].text.trim();
    const clean = raw.replace(/```json|```/g, "").trim();
    return { ...existingState, ...JSON.parse(clean) };
  } catch {
    return existingState;
  }
}
