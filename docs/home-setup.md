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

```bash
npm run home:parent
```

The third command sets the password of the [parent page](#the-parent-page). Choose one the children don't know. Run it again to change it, then restart the app.

## Start

```bash
npm run home
```

It takes a moment to build, then prints two addresses: one for this computer and one for other devices on the same Wi-Fi. Leave the window open. Press Ctrl+C to stop.

- If macOS asks whether to accept incoming connections, choose **Allow**.
- The Mac won't fall asleep from inactivity while the app runs, but closing the lid still puts it to sleep.
- The Wi-Fi address can change after a router restart. The command always prints the current one.

## First time for each child

1. Open the address and choose **Sign up**. Make one account per child with their real age, because the age sets how Happy talks. The name and gender let Happy speak to them with the right words; choose "Prefer not to say" if you'd rather not share it. All of this can be changed later in Settings.
2. The email is only a login name; nothing is sent to it. Write the passwords down, because there is no "forgot password" yet.
3. Sign-up closes for good after **3 accounts**, so make all of them straight away. After that, the sign-up buttons disappear and nobody else can register. For more places, start with, for example, `MAX_ACCOUNTS=4 npm run home`, and use the same command until the new account is made.
4. Sit with them for the first few sessions.

## The parent page

Open `/parent` after the address, for example `http://localhost:3100/parent`, or choose **For parents** on the login page. It has its own password, so it doesn't use up one of the accounts and a child's login can't open it. It locks after an hour, or when you press **Lock**.

### Learning

- For each child it shows what needs practice, what is getting better and what is going well, judged on the latest 4 chats about each topic. Below that is a summary of each chat, with the child's own words, the help they needed and something to practise next.
- Opening the page reads new chats, about 0.2 cents each. A child's 20 newest are read at once; a button reads the older ones.
- **It can be wrong.** It is written by the same AI as Happy. Treat it as a hint about where to look, and check the child's own words.
- **Worries are left out of the summaries.** If a child tells Happy that something is wrong at home or school, no summary mentions it and nothing warns you. You only see it by reading the chat. Happy tells them to talk to a grown-up they trust.
- **Read the chat** opens a chat word for word, with the files your child sent in it. The children can't delete chats. Only you can, with **Delete for good** at the end of the chat, which also removes it for them.
- **Tell your children about it.** The chat screen and Settings say that their grown-up can read their chats, and Happy says so if they ask.

### Files

Add textbook pages, class notes or worksheets for one child or for both. Happy uses them in all of that child's chats, and the child can open them under **My library**. Only you can add or remove them. A file a child adds with 📎 is used in that chat only.

Files can be up to 15 MB. Scanned PDFs (photos of pages, where you can't select the words) can have up to 100 pages, so split longer ones, for example by chapter. Happy reads scans page by page, which takes a minute or two for a long one, and every page is sent to Amazon Bedrock for that. If a page can't be read, the file list says which one. In PDFs where you can select the words, Happy reads only the words, not the pictures.

Children can ask for "question 3 on page 12", using the number printed on the page. With several books, give each file a clear name such as "Singapore Maths 6A", so they can say which one they mean.

Tick **This is an answer key** before adding a file with solutions. Happy checks work with it, and the children can't list or open it. Happy is told not to give the answers away, but an AI can slip, so don't add a key for a test they mustn't see.

### Teaching note

Tell Happy what suits each child, in a few short lines:

```text
Gets discouraged quickly, so praise effort before correcting.
Loves soccer and Minecraft.
Use short sentences and give one step at a time.
```

Happy follows it from the next message, also in open chats. It can't switch off "hints before answers" or the safety rules. If it doesn't fit the tutor style your child picked in Settings, your note wins. The child doesn't see the note, but Happy could let something slip, so write it as if they might read it.

## Speaking instead of typing

- **On this computer** (`http://localhost:3100`), click the microphone next to the message box, talk, and click it again. The words appear in the box to check before sending. A recording can be up to a minute long and costs about 1 cent a minute.
- **On phones and tablets**, browsers don't allow web pages to use the microphone over plain http. Tap the message box and use the microphone on the device's own keyboard instead.

## Good to know

- **Safety.** The filter checks every message a child types. It doesn't check Happy's replies or uploaded files. If it blocks a message that sounds like someone is hurting the child, Happy answers with a caring note to tell a trusted grown-up. Nobody is notified, and the summaries on the parent page leave it out, so please talk with them about how it's going.
- **Memory.** Happy keeps a short learning note for each child and uses it in new chats. Read, edit, clear or switch it off under Settings, "What Happy remembers", in that child's account. It is told to leave out personal details, but glance at it now and then.
- **Mistakes.** Happy sometimes gets things wrong, including telling a child a right answer needs another look.
- **Privacy.** Accounts, chats and files are saved in `.data-home` on your computer. Messages, and the parts of documents needed to answer them, are sent to Amazon Bedrock. Recordings from the microphone button are sent to Amazon Transcribe and aren't saved by the app. AWS may keep Transcribe audio to improve its service unless you [opt out with an AWS Organizations policy](https://docs.aws.amazon.com/transcribe/latest/dg/opt-out.html), so set that up before the children use the button. To switch the button off, start with `SPEECH_PROVIDER=off npm run home`.
- **Home network only.** Traffic on your Wi-Fi isn't encrypted (plain http), so use this only on a network you trust, never on public Wi-Fi, and don't forward the port on your router. Use a password that isn't used anywhere else.
- **Limits.** 100 messages, 100 recordings and 20 uploads a day per child, and 100 files a day on the parent page. Change them for one run with, for example, `DAILY_MESSAGE_LIMIT=50 npm run home`.
- **Backup.** Copy the `.data-home` folder. Deleting it removes all accounts and chats.

## Remove the filter

The filter has no monthly fee. To delete it, use the ID in `.data-home/guardrail.json`:

```bash
aws bedrock delete-guardrail --region us-east-1 --guardrail-identifier <id>
```
