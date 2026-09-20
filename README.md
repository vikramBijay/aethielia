This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.






Humare paas total **8 steps** bache hain Aethelia V1 ko puri tarah complete karne ke liye. (Steps 0, 2, and 3 aap already complete kar chuke ho apni beautiful UI ke sath!).

Yahan pura roadmap hai ki hum kitne steps mein kya karenge, aur kaunsi file (page) par kaam hoga:

### 🛠️ 1. The Foundation (Data Structure)
* **Step 1: TypeScript Types** 
  * **File:** `src/lib/types.ts` (New File)
  * **Kya karenge:** Frontend aur backend ke beech data match karne ke liye central types banayenge (e.g., `Message` kaisa dikhega, aur AI ka response `question` hai ya `final_prompt`). Phir `ChatBox.tsx` ko update karenge taaki wo in types ko use kare.

### 🔒 2. Backend Security & Engine
* **Step 4: Environment Variables**
  * **File:** `.env.local` (New File)
  * **Kya karenge:** Apna `OPENROUTER_API_KEY` yahan securely store karenge taaki browser mein leak na ho.
* **Step 5 & 6: The LLM Router**
  * **File:** `src/lib/llmRouter.ts` (New File)
  * **Kya karenge:** OpenRouter API ko call karne ka function likhenge. Isme fallback logic bhi daalenge (Agar Model A fail hua, toh automatically Model B chalega).

### 🧠 3. The AI Brain & API Bridge
* **Step 7: The System Prompt**
  * **File:** `src/lib/systemPrompt.ts` (New File)
  * **Kya karenge:** Aethelia ka "dimag" likhenge. Strict instructions taaki wo guess (hallucinate) na kare, aur humesha ya toh clarifying questions pooche ya strict JSON output de.
* **Step 8 & 9: The API Route (Endpoint)**
  * **File:** `src/app/api/chat/route.ts` (New File)
  * **Kya karenge:** Ye hamara backend server banega. Ye frontend se message lega, System Prompt attach karega, LLM ko bhejega, aur JSON output ko safely frontend ko wapas bhejega.

### 🔌 4. The Final Connection
* **Step 10: Wire Frontend to Backend**
  * **File:** `src/components/ChatBox.tsx` (Modify Existing File)
  * **Kya karenge:** Jo abhi aapne fake `setTimeout` (1.2 seconds delay) lagaya hua hai, usko delete karke wahan real `fetch()` call lagayenge jo hamare `/api/chat` se baat karega.
* **Step 11: Visual Polish**
  * **File:** `src/components/ChatBox.tsx` (Modify Existing File)
  * **Kya karenge:** UI mein logic lagayenge ki agar Aethelia ne `question` pucha hai toh message alag design ka dikhe, aur agar `final_prompt` diya hai toh uske upar ek copy button aaye.

---

**Total bache hain:** 5 nayi files banani hain, aur 1 existing file (`ChatBox.tsx`) ko modify karna hai. 

Jaise hi aap permission doge, hum seedha **Step 1 (`src/lib/types.ts`)** banakar shuru karenge! Boliye, start karein?