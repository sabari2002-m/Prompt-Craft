const vscode = require('vscode');
const https = require('https');

// Azure OpenAI Configuration (same as app.py)
const ENDPOINT = "https://ai-xm-openai-msdn-cus.openai.azure.com/openai/deployments/XomeGPT-4/chat/completions?api-version=2024-02-01";
const API_KEY = "5e9dd929597b422ebc90ed1d1d6eacdf";

/**
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
    console.log('PromptPerfect extension is now active!');
    
    // Create a status bar item
    const statusBarItem = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Right,
        100  // High priority to ensure visibility
    );
    statusBarItem.text = "$(star) Prompt Perfect";
    statusBarItem.command = 'promptperfect.processPrompt';
    statusBarItem.tooltip = 'Click to rectify your prompt with Azure OpenAI';
    statusBarItem.show();

    // Register the main command
    let disposable = vscode.commands.registerCommand('promptperfect.processPrompt', async () => {
        try {
            // Show input box for user to enter prompt
            const userPrompt = await vscode.window.showInputBox({
                placeHolder: 'Enter your prompt to rectify...',
                prompt: 'Enter your prompt and it will be rectified using Azure OpenAI',
                ignoreFocusOut: true
            });

            if (!userPrompt) {
                return; // User cancelled
            }

            // Show processing message
            vscode.window.showInformationMessage('✨ Rectifying your prompt...');

            // Process the prompt with Azure OpenAI (same as app.py)
            const rectifiedPrompt = await rectifyPrompt(userPrompt);

            // Copy rectified prompt to clipboard
            await vscode.env.clipboard.writeText(rectifiedPrompt);
            
            // Automatically paste into Copilot chat
            try {
                // Focus on Copilot chat panel
                await vscode.commands.executeCommand('workbench.panel.chat.view.copilot.focus');
                
                // Wait for chat to be ready
                await new Promise(resolve => setTimeout(resolve, 500));
                
                // Paste the rectified prompt from clipboard
                await vscode.commands.executeCommand('editor.action.clipboardPasteAction');
                
                vscode.window.showInformationMessage('✅ Rectified prompt pasted into Copilot chat!');
            } catch (pasteError) {
                // Fallback: just show message if auto-paste fails
                console.error('Auto-paste failed:', pasteError);
                const action = await vscode.window.showInformationMessage(
                    '✅ Prompt rectified and copied to clipboard! Please paste it in Copilot chat manually.',
                    'Show Full Result'
                );
                
                if (action === 'Show Full Result') {
                    const doc = await vscode.workspace.openTextDocument({
                        content: `Original Prompt:\n${userPrompt}\n\n${'='.repeat(80)}\n\nRectified Prompt:\n${rectifiedPrompt}`,
                        language: 'markdown'
                    });
                    await vscode.window.showTextDocument(doc);
                }
            }
            
        } catch (error) {
            vscode.window.showErrorMessage('PromptPerfect Error: ' + error.message);
            console.error('PromptPerfect error:', error);
        }
    });

    context.subscriptions.push(disposable, statusBarItem);
    console.log('PromptPerfect commands registered successfully');
}

/**
 * Rectify prompt using Azure OpenAI (matching app.py functionality)
 * @param {string} userPrompt - The user's prompt to rectify
 * @returns {Promise<string>} - The rectified prompt
 */
async function rectifyPrompt(userPrompt) {
    const url = new URL(ENDPOINT);
    
    const postData = JSON.stringify({
        messages: [
            {
                role: "system",
                content: "You are a prompt rectifier agent. Your job is to rewrite user prompts so they are clear, well-structured, specific, and free of ambiguity or errors. The output should be a single, improved prompt that an AI model can easily understand and act on."
            },
            {
                role: "user",
                content: userPrompt
            }
        ],
        max_tokens: 200,
        temperature: 0.5
    });

    return new Promise((resolve, reject) => {
        const options = {
            hostname: url.hostname,
            port: 443,
            path: url.pathname + url.search,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'api-key': API_KEY,
                'Content-Length': Buffer.byteLength(postData)
            }
        };

        const req = https.request(options, (res) => {
            let data = '';

            res.on('data', (chunk) => {
                data += chunk;
            });

            res.on('end', () => {
                try {
                    if (res.statusCode !== 200) {
                        reject(new Error(`API request failed with status ${res.statusCode}: ${data}`));
                        return;
                    }
                    
                    const response = JSON.parse(data);
                    const rectifiedPrompt = response.choices[0].message.content.trim();
                    resolve(rectifiedPrompt);
                } catch (error) {
                    reject(new Error(`Failed to parse response: ${error.message}`));
                }
            });
        });

        req.on('error', (error) => {
            reject(new Error(`Request failed: ${error.message}`));
        });

        req.write(postData);
        req.end();
    });
}

function deactivate() {
    console.log('PromptPerfect extension deactivated');
}

module.exports = {
    activate,
    deactivate
};