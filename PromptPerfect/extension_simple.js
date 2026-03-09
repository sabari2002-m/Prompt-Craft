const vscode = require('vscode');
const fetch = require('node-fetch');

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
    statusBarItem.tooltip = 'Click to enhance your prompt with AI';
    statusBarItem.show();

    // Register the main command
    let disposable = vscode.commands.registerCommand('promptperfect.processPrompt', async () => {
        try {
            // Show input box for prompt
            const prompt = await vscode.window.showInputBox({
                placeHolder: 'Enter your prompt to enhance...',
                prompt: 'Enter your prompt and PromptPerfect will refine it',
                ignoreFocusOut: true
            });

            if (prompt) {
                // Show progress
                vscode.window.showInformationMessage('Processing your prompt...');
                
                // Process the prompt
                const processedPrompt = await processPrompt(prompt);

                // Try to insert into Copilot chat
                try {
                    // Method 1: Direct Copilot commands
                    await vscode.commands.executeCommand('github.copilot.chat.show');
                    await new Promise(resolve => setTimeout(resolve, 500));
                    
                    await vscode.commands.executeCommand('github.copilot.chat.clearInput');
                    await new Promise(resolve => setTimeout(resolve, 200));
                    
                    await vscode.commands.executeCommand('github.copilot.chat.insertText', processedPrompt);
                    await new Promise(resolve => setTimeout(resolve, 200));
                    
                    await vscode.commands.executeCommand('github.copilot.chat.submit');
                    
                    vscode.window.showInformationMessage('✅ Enhanced prompt sent to Copilot!');
                } catch (e) {
                    // Method 2: Fallback to workbench commands
                    try {
                        await vscode.commands.executeCommand('workbench.panel.chat.view.copilot.focus');
                        await new Promise(resolve => setTimeout(resolve, 300));
                        
                        await vscode.env.clipboard.writeText(processedPrompt);
                        await vscode.commands.executeCommand('editor.action.clipboardPasteAction');
                        await vscode.commands.executeCommand('workbench.action.chat.send');
                        
                        vscode.window.showInformationMessage('✅ Enhanced prompt sent to Copilot!');
                    } catch (error) {
                        // Method 3: Final fallback - copy to clipboard
                        await vscode.env.clipboard.writeText(processedPrompt);
                        vscode.window.showInformationMessage(
                            'Enhanced prompt copied to clipboard! Paste it in Copilot chat.',
                            'Open Chat'
                        ).then(selection => {
                            if (selection === 'Open Chat') {
                                vscode.commands.executeCommand('workbench.panel.chat.view.copilot.focus');
                            }
                        });
                    }
                }
            }
        } catch (error) {
            vscode.window.showErrorMessage('Error: ' + error.message);
            console.error('PromptPerfect error:', error);
        }
    });

    context.subscriptions.push(disposable, statusBarItem);
    console.log('PromptPerfect commands registered successfully');
}

async function processPrompt(prompt) {
    const ENDPOINT = "https://ai-xm-openai-msdn-cus.openai.azure.com/openai/deployments/XomeGPT-4/chat/completions?api-version=2024-02-01";
    const API_KEY = "5e9dd929597b422ebc90ed1d1d6eacdf";

    try {
        const response = await fetch(ENDPOINT, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'api-key': API_KEY
            },
            body: JSON.stringify({
                messages: [
                    {
                        role: "system",
                        content: "You are a prompt enhancement specialist. Transform user prompts into clear, specific, and well-structured versions that will produce better results from AI models. Focus on clarity, specificity, and proper context while maintaining the original intent."
                    },
                    {
                        role: "user",
                        content: prompt
                    }
                ],
                max_tokens: 200,
                temperature: 0.3
            })
        });

        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        return data.choices[0].message.content.trim();
    } catch (error) {
        console.error('API Error:', error);
        throw new Error(`Failed to process prompt: ${error.message}`);
    }
}

function deactivate() {
    console.log('PromptPerfect extension deactivated');
}

module.exports = {
    activate,
    deactivate
};