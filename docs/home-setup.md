# Running Happy Tutor at home

Use this to let a few children use Happy Tutor on your home Wi-Fi, without hosting it on AWS. The app and its data stay on your computer. Only the AI runs on AWS, so you pay about 0.1-0.3 cents per message and nothing per month.

You need Node.js 20 or newer and AWS credentials that can use Amazon Bedrock (Part A of [aws-setup.md](aws-setup.md)). The microphone button also needs the `transcribe:StartStreamTranscription` permission, which `AdministratorAccess` includes.

## Set up (once)

```bash
npm install
```

```bash
npm run home:filter
```

The second command creates the child-safety filter (an Amazon Bedrock Guardrail) in your AWS account and saves its ID in `.data-home`. The app won't start in home mode without it.

## Start

```bash
npm run home
```

It takes a moment to build, then prints two addresses: one for this computer and one for other devices on the same Wi-Fi. Leave the window open. Press Ctrl+C to stop.

- If macOS asks whether to accept incoming connections, choose **Allow**.
- The Mac won't fall asleep from inactivity while the app runs, but closing the lid still puts it to sleep.
- The Wi-Fi address can change after a router restart. The command always prints the current one.

## First time for each child

1. Open the address and choose **Sign up**. Make one account per child with their real age, because the age sets how Happy talks.
2. The email is only a login name; nothing is sent to it. Write the passwords down, because there is no "forgot password" yet.
3. Sign-up closes for good after **3 accounts**, so make all of them straight away. After that, the sign-up buttons disappear and nobody else can register. For more places, start with, for example, `MAX_ACCOUNTS=4 npm run home`, and use the same command until the new account is made.
4. Sit with them for the first few sessions.

## Speaking instead of typing

- **On this computer** (`http://localhost:3100`), click the microphone next to the message box, talk, and click it again. The words appear in the box to check before sending. A recording can be up to a minute long and costs about 1 cent a minute.
- **On phones and tablets**, browsers don't allow web pages to use the microphone over plain http. Tap the message box and use the microphone on the device's own keyboard instead.

## Good to know

- **Safety.** The filter checks every message a child types. It doesn't check Happy's replies or uploaded files. If it blocks a message that sounds like someone is hurting the child, Happy answers with a caring note to tell a trusted grown-up. Nobody is notified, so please look in on their chats.
- **Memory.** Happy keeps a short learning note for each child and uses it in new chats. Read, edit, clear or switch it off under Settings, "What Happy remembers", in that child's account. It is told to leave out personal details, but glance at it now and then.
- **Mistakes.** Happy sometimes gets things wrong, including telling a child a right answer needs another look.
- **Privacy.** Accounts, chats and files are saved in `.data-home` on your computer. Messages, and the parts of documents needed to answer them, are sent to Amazon Bedrock. Recordings from the microphone button are sent to Amazon Transcribe and aren't saved by the app. AWS may keep Transcribe audio to improve its service unless you [opt out with an AWS Organizations policy](https://docs.aws.amazon.com/transcribe/latest/dg/opt-out.html), so set that up before the children use the button. To switch the button off, start with `SPEECH_PROVIDER=off npm run home`.
- **Home network only.** Traffic on your Wi-Fi isn't encrypted (plain http), so use this only on a network you trust, never on public Wi-Fi, and don't forward the port on your router. Use a password that isn't used anywhere else.
- **Limits.** 100 messages, 100 recordings and 20 uploads a day per child. Change them for one run with, for example, `DAILY_MESSAGE_LIMIT=50 npm run home`.
- **Backup.** Copy the `.data-home` folder. Deleting it removes all accounts and chats.

## Remove the filter

The filter has no monthly fee. To delete it, use the ID in `.data-home/guardrail.json`:

```bash
aws bedrock delete-guardrail --region us-east-1 --guardrail-identifier <id>
```
