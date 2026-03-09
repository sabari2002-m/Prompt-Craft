import requests
import sys

ENDPOINT = "https://ai-xm-openai-msdn-cus.openai.azure.com/openai/deployments/XomeGPT-4/chat/completions?api-version=2024-02-01"
API_KEY = "5e9dd929597b422ebc90ed1d1d6eacdf"

def rectify_prompt(user_prompt):
    headers = {
        "Content-Type": "application/json",
        "api-key": API_KEY
    }
    data = {
        "messages": [
            {"role": "system", "content": "You are a prompt rectifier agent. Your job is to rewrite user prompts so they are clear, well-structured, specific, and free of ambiguity or errors. The output should be a single, improved prompt that an AI model can easily understand and act on."},
            {"role": "user", "content": user_prompt}
        ],
        "max_tokens": 200,
        "temperature": 0.5
    }
    try:
        response = requests.post(ENDPOINT, headers=headers, json=data)
        response.raise_for_status()
        return response.json()["choices"][0]["message"]["content"].strip()
    except Exception as e:
        return f"Error: {e}"

if __name__ == '__main__':
    if len(sys.argv) > 1:
        user_prompt = ' '.join(sys.argv[1:])
    else:
        user_prompt = input("Enter your prompt to rectify: ")
    print("Rectified Prompt:")
    print(rectify_prompt(user_prompt))