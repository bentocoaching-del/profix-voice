import twilio from "twilio";

const VoiceResponse = twilio.twiml.VoiceResponse;

export function handleIncomingCall(req, res) {
  const callSid = req.body.CallSid;
  const from = req.body.From;
  console.log(`📲 Incoming call  SID=${callSid}  from=${from}`);

  const twiml = new VoiceResponse();
  twiml.pause({ length: 1 });

  const connect = twiml.connect();
  const stream = connect.stream({
    url: `wss://${req.headers.host}/media-stream`,
  });
  stream.parameter({ name: "callSid", value: callSid });
  stream.parameter({ name: "from", value: from });

  res.type("text/xml");
  res.send(twiml.toString());
}
