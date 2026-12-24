# Running Happy Tutor at home

Use this to let a few children use Happy Tutor on your home Wi-Fi, without hosting it on AWS. The app and its data stay on your computer. Only the AI runs on AWS, so you pay about 0.1-0.3 cents per message and nothing per month.

You need Node.js 20 or newer and AWS credentials that can use Amazon Bedrock (Part A of [aws-setup.md](aws-setup.md)).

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
2. The email is only a login name; nothing is sent to it.
3. Sit with them for the first few sessions.

## Good to know

- **Safety.** The filter checks every message a child types. It doesn't check Happy's replies or uploaded files. If it blocks a message that sounds like someone is hurting the child, Happy answers with a caring note to tell a trusted grown-up. Nobody is notified, so please look in on their chats.
- **Memory.** Happy keeps a short learning note for each child and uses it in new chats. Read, edit, clear or switch it off under Settings, "What Happy remembers", in that child's account. It is told to leave out personal details, but glance at it now and then.
- **Mistakes.** Happy sometimes gets things wrong, including telling a child a right answer needs another look.
- **Privacy.** Accounts, chats and files are saved in `.data-home` on your computer. Messages, and the parts of documents needed to answer them, are sent to Amazon Bedrock.
- **Home network only.** Traffic on your Wi-Fi isn't encrypted (plain http), so use this only on a network you trust, never on public Wi-Fi, and don't forward the port on your router. Use a password that isn't used anywhere else.
- **Limits.** 100 messages and 20 uploads a day per child. Change them for one run with, for example, `DAILY_MESSAGE_LIMIT=50 npm run home`.
- **Backup.** Copy the `.data-home` folder. Deleting it removes all accounts and chats.

## Remove the filter

The filter has no monthly fee. To delete it, use the ID in `.data-home/guardrail.json`:

```bash
aws bedrock delete-guardrail --region us-east-1 --guardrail-identifier <id>
```
