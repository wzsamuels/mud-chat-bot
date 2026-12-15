import { appendFileSync, existsSync, mkdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_DIR = path.join(__dirname, '../logs');
const ERROR_LOG_FILE = path.join(LOG_DIR, 'error.log');
const CHAT_LOG_FILE = path.join(LOG_DIR, 'chat.log');

// Ensure logs directory exists
if (!existsSync(LOG_DIR)) {
  mkdirSync(LOG_DIR);
}

export function logError(error, context = '') {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${context}: ${error.message}\n${error.stack}\n\n`;
  appendFileSync(ERROR_LOG_FILE, logMessage);
}

export function logMessage(message) {
  const timestamp = new Date().toISOString();
  const logEntry = `[${timestamp}] ${message}\n`;
  appendFileSync(CHAT_LOG_FILE, logEntry);
}

export function formatReply(text, {userName, channelName = null, whisper = false}) {
  let messageToSend;
  // One reply must be exactly one MUD command: never let a newline through.
  text = String(text).replace(/[\r\n]+/g, ' ');

  if(whisper) {
    console.log("Whisper detected")
    messageToSend = `.${userName} ${text}\n`;
  } else if (channelName) {
    messageToSend = `#${channelName} ..${userName} ${text}\n`;
  } else {
    messageToSend = `..${userName} ${text}\n`;
  } 

  return messageToSend
}
