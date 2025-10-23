
import { GoogleGenAI } from "@google/genai";

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
  throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

const model = 'gemini-2.5-flash';

export const getEmojiForExpression = async (base64Image: string): Promise<string> => {
  try {
    const imagePart = {
      inlineData: {
        mimeType: 'image/jpeg',
        data: base64Image,
      },
    };

    const textPart = {
      text: "Analyze the facial expression in this image. Respond with ONLY the single most fitting emoji. Do not add any text, explanation, or any other characters."
    };

    const response = await ai.models.generateContent({
        model: model,
        contents: { parts: [imagePart, textPart] },
    });

    const emoji = response.text.trim();
    
    // Basic validation to ensure it's likely an emoji
    if (emoji.length > 4 || !/\p{Emoji}/u.test(emoji)) {
        console.warn("Received a non-emoji or long response:", emoji);
        return "🤔";
    }

    return emoji;
  } catch (error) {
    console.error("Error generating emoji:", error);
    throw new Error("Failed to analyze expression.");
  }
};
