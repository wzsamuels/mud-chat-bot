import readline from 'node:readline/promises';
import Bot from './src/Bot.js';

const bot = new Bot('slm');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: '> ',
});

// Input can end (Ctrl+D) while a reply is pending; prompting after that throws.
let closed = false;
rl.once('close', () => { closed = true; });

console.log('You can start chatting with the bot. Type your message and press Enter. Ctrl+D to quit.');
rl.prompt();

for await (const line of rl) {
  if (line.trim() === '') {
    console.log('Please enter a message.');
  } else {
    try {
      const reply = await bot.generateReply(line);
      console.log('\nBot: ' + reply.join('\n') + '\n');
    } catch (error) {
      console.error('Error:', error.message);
    }
  }
  if (!closed) rl.prompt();
}
