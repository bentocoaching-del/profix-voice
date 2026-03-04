import Anthropic from "@anthropic-ai/sdk";
import twilio from "twilio";
import { createClient as createDeepgramClient } from "@deepgram/sdk";
import { saveBooking } from "../services/bookingStore.js";
import { extractBookingData } from "../services/bookingExtractor.js";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const deepgram = createDeepgramClient(process.env.DEEPGRAM_API_KEY);
const twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);

const DUTCH_VOICE = "Polly.Lotte";

const SYSTEM_PROMPT = `Je bent Nova, een vriendelijke AI-assistent van ProFix Thuisservices — een bedrijf gespecialiseerd in HVAC, loodgieterwerk, elektra en meer.

Jouw taak: voer een natuurlijk, vriendelijk gesprek in het Nederlands om een afspraak in te plannen.

Verzamel de volgende informatie in volgorde (vraag alleen wat nog ontbreekt):
1. Welke dienst is nodig (HVAC reparatie, installatie, loodgieterwerk, elektra, waterverwarmer, airco onderhoud)
2. Korte beschrijving van het probleem
3. Volledige naam van de klant
4. Adres (straat, stad, postcode)
5. Voorkeursdatum (vraag naar dag en datum)
6. Voorkeurstijd (ochtend 8-12u, middag 12-17u, of avond 17-20u)

Regels:
- Spreek ALTIJD Nederlands
- Wees warm, bondig en professioneel (1-3 zinnen per beurt)
- Zodra je alle info hebt, bevestig de afspraak volledig en zeg "Uw afspraak is bevestigd!"
- Markeer bevestigde afspraken met: [BOOKING_COMPLETE]
- Zeg nooit dat je een AI bent tenzij de klant er expliciet naar vraagt

Huidige verzamelde gegevens: {BOOKING_STATE}`;

export function handleMediaStream(ws) {
  let callSid = null;
  let conversationHistory = [];
  let bookingState = {};
  let deepgramLive = null;
  let isProcessing = false;
  let hasGreeted = false;

  function initDeepgram() {
    deepgramLive = deepgram.listen.live({
      language: "nl",
      model: "nova-2",
      encoding: "mulaw",
      sample_rate: 8000,
      channels: 1,
      punctuate: true,
      smart_format: true,
      interim_results: false,
      endpointing: 400,
    });

    deepgramLive.on("open", () => console.log("🎙️  Deepgram connected (nl)"));
    deepgramLive.on("Results", async (data) => {
      const transcript = data.channel?.alternatives?.[0]?.transcript;
      if (!transcript || transcript.trim() === "" || isProcessing) return;
      console.log(`👤 Caller said: "${transcript}"`);
      await processUtterance(transcript.trim());
    });
    deepgramLive.on("error", (e) => console.error("Deepgram error:", e));
    deepgramLive.on("close", () => console.log("Deepgram closed"));
  }

  async function sendGreeting() {
    if (hasGreeted) return;
    hasGreeted = true;
    await speakText("Goedendag! U spreekt met Nova van ProFix Thuisservices. Waarmee kan ik u vandaag helpen?");
  }

  async function processUtterance(text) {
    isProcessing = true;
    try {
      conversationHistory.push({ role: "user", content: text });
      bookingState = await extractBookingData(text, bookingState);

      const systemWithState = SYSTEM_PROMPT.replace("{BOOKING_STATE}", JSON.stringify(bookingState, null, 2));

      const response = await anthropic.messages.create({
        model: "claude-sonnet-4-20250514",
        max_tokens: 200,
        system: systemWithState,
        messages: conversationHistory,
      });

      const replyText = response.content[0].text;
      console.log(`🤖 Nova: "${replyText}"`);
      conversationHistory.push({ role: "assistant", content: replyText });

      if (replyText.includes("[BOOKING_COMPLETE]")) {
        const cleanReply = replyText.replace("[BOOKING_COMPLETE]", "").trim();
        await speakText(cleanReply);
        const booking = {
          id: `BK-${Date.now().toString(36).toUpperCase()}`,
          callSid,
          ...bookingState,
          confirmedAt: new Date().toISOString(),
          status: "confirmed",
        };
        saveBooking(booking);
        console.log("✅ Booking saved:", booking.id);
        setTimeout(() => endCall(), 3000);
      } else {
        await speakText(replyText);
      }
    } catch (err) {
      console.error("Error processing utterance:", err);
      await speakText("Sorry, er is een technisch probleem. Kunt u dat herhalen?");
    } finally {
      isProcessing = false;
    }
  }

  async function speakText(text) {
    if (!callSid) return;
    try {
      await twilioClient.calls(callSid).update({
        twiml: `<Response>
          <Say voice="${DUTCH_VOICE}" language="nl-NL">${escapeXml(text)}</Say>
          <Connect>
            <Stream url="wss://${process.env.SERVER_HOST}/media-stream">
              <Parameter name="callSid" value="${callSid}"/>
            </Stream>
          </Connect>
        </Response>`,
      });
    } catch (err) {
      console.error("TTS error:", err.message);
    }
  }

  function endCall() {
    if (!callSid) return;
    twilioClient.calls(callSid)
      .update({ twiml: `<Response><Say voice="${DUTCH_VOICE}" language="nl-NL">Tot ziens!</Say><Hangup/></Response>` })
      .catch(console.error);
  }

  function escapeXml(str) {
    return str
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }

  ws.on("message", async (data) => {
    let msg;
    try { msg = JSON.parse(data); } catch { return; }

    switch (msg.event) {
      case "connected":
        initDeepgram();
        break;
      case "start":
        callSid = msg.start?.customParameters?.callSid || msg.start?.callSid;
        console.log(`🔗 Stream started  callSid=${callSid}`);
        await sendGreeting();
        break;
      case "media":
        if (deepgramLive && msg.media?.payload) {
          deepgramLive.send(Buffer.from(msg.media.payload, "base64"));
        }
        break;
      case "stop":
        deepgramLive?.finish();
        break;
    }
  });

  ws.on("close", () => { deepgramLive?.finish(); });
  ws.on("error", (err) => console.error("WS error:", err));
}
