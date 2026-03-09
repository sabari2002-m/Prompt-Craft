const vscode = require('vscode');
const fetch = require('node-fetch');

/**
 * 
 * @param {vscode.ExtensionContext} context
 */
function activate(context) {
    // Create a status bar item positioned near Go Live
    const statusBarItem = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Right,
        1  // High priority on the right side to be near Copilot
    );
    statusBarItem.text = "$(star) Prompt Perfect";  // Full name with star icon
    statusBarItem.command = 'promptperfect.processPrompt';
    statusBarItem.tooltip = '✨ Prompt Perfect: Enhance and send to Copilot chat';
    statusBarItem.show();

    let disposable = vscode.commands.registerCommand('promptperfect.processPrompt', async () => {
        // Show quick pick for input method
        const inputMethod = await vscode.window.showQuickPick([
            {
                label: '$(edit) Type Prompt',
                description: 'Enter your prompt using keyboard',
                value: 'text'
            },
            {
                label: '$(mic) Voice Input',
                description: 'Speak your prompt using voice-to-text',
                value: 'voice'
            }
        ], {
            placeHolder: 'Choose input method for your prompt',
            ignoreFocusOut: true
        });

        if (!inputMethod) return;

        let prompt;
        
        if (inputMethod.value === 'text') {
            // Text input method
            prompt = await vscode.window.showInputBox({
                placeHolder: 'Enter your prompt to enhance...',
                prompt: 'Enter your prompt and PromptPerfect will refine it',
                ignoreFocusOut: true
            });
        } else {
            // Voice input method
            prompt = await getVoiceInput();
        }

        if (prompt) {
            try {
                // Process the prompt
                const processedPrompt = await processPrompt(prompt);

                // Try to insert directly into Copilot chat
                try {
                    // 1. Show and focus Copilot chat
                    await vscode.commands.executeCommand('github.copilot.chat.show');
                    await new Promise(resolve => setTimeout(resolve, 300));
                    
                    // 2. Clear any existing input
                    await vscode.commands.executeCommand('github.copilot.chat.clearInput');
                    await new Promise(resolve => setTimeout(resolve, 200));
                    
                    // 3. Insert the prompt directly
                    await vscode.commands.executeCommand('github.copilot.chat.insertText', processedPrompt);
                    await new Promise(resolve => setTimeout(resolve, 200));
                    
                    // 4. Submit the prompt
                    await vscode.commands.executeCommand('github.copilot.chat.submit');

                    // Show success message
                    vscode.window.showInformationMessage('Prompt enhanced and sent to Copilot chat');
                } catch (e) {
                    // If direct method fails, try alternative approaches
                    try {
                        // Try each possible command in sequence
                        const commands = [
                            ['workbench.action.chat.insertCommand', processedPrompt],
                            ['github.copilot.chat.insertInput', processedPrompt],
                            ['workbench.action.chat.insertText', { text: processedPrompt }]
                        ];

                        // Focus the chat first
                        await vscode.commands.executeCommand('workbench.panel.chat.view.copilot.focus');
                        await new Promise(resolve => setTimeout(resolve, 300));

                        // Try each command until one works
                        let success = false;
                        for (const [cmd, arg] of commands) {
                            try {
                                await vscode.commands.executeCommand(cmd, arg);
                                await vscode.commands.executeCommand('workbench.action.chat.send');
                                success = true;
                                break;
                            } catch {
                                continue;
                            }
                        }

                        if (!success) {
                            throw new Error('All direct methods failed');
                        }
                    } catch (error) {
                        // Final fallback: direct clipboard method
                        await vscode.env.clipboard.writeText(processedPrompt);
                        await vscode.commands.executeCommand('workbench.panel.chat.view.copilot.focus');
                        await new Promise(resolve => setTimeout(resolve, 200));
                        await vscode.commands.executeCommand('editor.action.clipboardPasteAction');
                        await vscode.commands.executeCommand('workbench.action.chat.send');
                    }
                }
            } catch (error) {
                vscode.window.showErrorMessage('Error processing prompt: ' + error.message);
            }
        }
    });

    context.subscriptions.push(disposable, statusBarItem);
}

async function getVoiceInput() {
    return new Promise(async (resolve, reject) => {
        try {
            // Create a webview panel for voice input
            const panel = vscode.window.createWebviewPanel(
                'voiceInput',
                'Voice Input - PromptPerfect',
                vscode.ViewColumn.One,
                {
                    enableScripts: true,
                    retainContextWhenHidden: true
                }
            );

            // HTML content for voice input
            panel.webview.html = getVoiceInputHTML();

            // Handle messages from the webview
            panel.webview.onDidReceiveMessage(
                message => {
                    switch (message.command) {
                        case 'voiceResult':
                            panel.dispose();
                            resolve(message.text);
                            return;
                        case 'voiceError':
                            panel.dispose();
                            vscode.window.showErrorMessage(`Voice input error: ${message.error}`);
                            reject(new Error(message.error));
                            return;
                        case 'voiceCancelled':
                            panel.dispose();
                            resolve(null);
                            return;
                        case 'switchToText':
                            panel.dispose();
                            // Show text input instead
                            vscode.window.showInputBox({
                                placeHolder: 'Enter your prompt to enhance...',
                                prompt: 'Enter your prompt and PromptPerfect will refine it',
                                ignoreFocusOut: true
                            }).then(textPrompt => {
                                resolve(textPrompt);
                            });
                            return;
                    }
                },
                undefined,
                []
            );

            // Handle panel disposal
            panel.onDidDispose(() => {
                resolve(null);
            });

        } catch (error) {
            vscode.window.showErrorMessage(`Failed to initialize voice input: ${error.message}`);
            reject(error);
        }
    });
}

function getVoiceInputHTML() {
    return `<!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Voice Input</title>
        <style>
            body {
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                padding: 20px;
                background: var(--vscode-editor-background);
                color: var(--vscode-editor-foreground);
                text-align: center;
            }
            .voice-container {
                max-width: 400px;
                margin: 0 auto;
                padding: 20px;
            }
            .mic-button {
                width: 100px;
                height: 100px;
                border-radius: 50%;
                border: 3px solid var(--vscode-button-background);
                background: var(--vscode-button-background);
                color: white;
                font-size: 32px;
                cursor: pointer;
                margin: 20px auto;
                display: flex;
                align-items: center;
                justify-content: center;
                transition: all 0.3s ease;
            }
            .mic-button:hover {
                background: var(--vscode-button-hoverBackground);
            }
            .mic-button.listening {
                background: #ff4444;
                animation: pulse 1s infinite;
            }
            @keyframes pulse {
                0% { transform: scale(1); }
                50% { transform: scale(1.1); }
                100% { transform: scale(1); }
            }
            .status {
                margin: 10px 0;
                font-size: 16px;
            }
            .transcript {
                margin: 20px 0;
                padding: 15px;
                border: 1px solid var(--vscode-input-border);
                border-radius: 4px;
                background: var(--vscode-input-background);
                min-height: 60px;
                text-align: left;
            }
            .buttons {
                margin: 20px 0;
            }
            .button {
                padding: 8px 16px;
                margin: 0 5px;
                border: none;
                border-radius: 4px;
                background: var(--vscode-button-background);
                color: var(--vscode-button-foreground);
                cursor: pointer;
            }
            .button:hover {
                background: var(--vscode-button-hoverBackground);
            }
            .button.secondary {
                background: var(--vscode-button-secondaryBackground);
                color: var(--vscode-button-secondaryForeground);
            }
        </style>
    </head>
    <body>
        <div class="voice-container">
            <h2>🎤 Voice Input</h2>
            <div class="mic-button" id="micButton">🎤</div>
            <div class="status" id="status">Initializing voice input...</div>
            <div class="transcript" id="transcript">Your speech will appear here...</div>
            <div class="buttons">
                <button class="button" id="useText" disabled>Use This Text</button>
                <button class="button secondary" id="cancel">Cancel</button>
                <button class="button secondary" id="retry">Try Again</button>
            </div>
            <div style="margin-top: 20px; font-size: 12px; color: var(--vscode-descriptionForeground);">
                <strong>Troubleshooting:</strong><br>
                • Allow microphone permissions when prompted<br>
                • Ensure you're using Chrome or Edge browser<br>
                • Check if your microphone is connected and working<br>
                • Speak clearly and at normal volume
            </div>
        </div>

        <script>
            const vscode = acquireVsCodeApi();
            
            let recognition;
            let isListening = false;
            let finalTranscript = '';

            // Initialize speech recognition
            function initSpeechRecognition() {
                if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
                    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
                    recognition = new SpeechRecognition();
                    
                    recognition.continuous = true;
                    recognition.interimResults = true;
                    recognition.lang = 'en-US';
                    recognition.maxAlternatives = 1;

                    recognition.onstart = function() {
                        isListening = true;
                        document.getElementById('micButton').classList.add('listening');
                        document.getElementById('status').textContent = '🎤 Listening... Speak now!';
                        console.log('Speech recognition started');
                    };

                    recognition.onresult = function(event) {
                        let interimTranscript = '';
                        finalTranscript = '';
                        
                        for (let i = 0; i < event.results.length; i++) {
                            const transcript = event.results[i][0].transcript;
                            if (event.results[i].isFinal) {
                                finalTranscript += transcript + ' ';
                            } else {
                                interimTranscript += transcript;
                            }
                        }
                        
                        const displayText = (finalTranscript + interimTranscript).trim();
                        document.getElementById('transcript').textContent = 
                            displayText || 'Your speech will appear here...';
                        
                        if (finalTranscript.trim()) {
                            document.getElementById('useText').disabled = false;
                        }
                    };

                    recognition.onend = function() {
                        isListening = false;
                        document.getElementById('micButton').classList.remove('listening');
                        const hasText = finalTranscript.trim();
                        document.getElementById('status').textContent = hasText ? 
                            '✅ Speech captured! You can use the text or try again.' : 
                            'Click the microphone to start speaking';
                        console.log('Speech recognition ended');
                    };

                    recognition.onerror = function(event) {
                        isListening = false;
                        document.getElementById('micButton').classList.remove('listening');
                        
                        let errorMessage = '';
                        switch(event.error) {
                            case 'not-allowed':
                                errorMessage = 'Microphone access denied. Please allow microphone permissions and reload.';
                                break;
                            case 'no-speech':
                                errorMessage = 'No speech detected. Please try again and speak clearly.';
                                break;
                            case 'audio-capture':
                                errorMessage = 'Audio capture failed. Check if microphone is connected.';
                                break;
                            case 'network':
                                errorMessage = 'Network error. Check your internet connection.';
                                break;
                            case 'service-not-allowed':
                                errorMessage = 'Speech service not allowed. Try using HTTPS or localhost.';
                                break;
                            default:
                                errorMessage = 'Speech recognition error: ' + event.error;
                        }
                        
                        document.getElementById('status').textContent = '❌ ' + errorMessage;
                        console.error('Speech recognition error:', event.error);
                        
                        // Don't close on certain errors, let user try again
                        if (event.error === 'no-speech') {
                            return;
                        }
                        
                        vscode.postMessage({
                            command: 'voiceError',
                            error: errorMessage
                        });
                    };

                    return true;
                } else {
                    document.getElementById('status').textContent = 
                        '❌ Speech recognition not supported in this browser. Try Chrome or Edge.';
                    document.getElementById('micButton').style.opacity = '0.5';
                    return false;
                }
            }

            // Request microphone permission
            async function requestMicrophonePermission() {
                try {
                    // Check if permissions API is available
                    if (navigator.permissions) {
                        const permission = await navigator.permissions.query({ name: 'microphone' });
                        console.log('Microphone permission status:', permission.state);
                        
                        if (permission.state === 'denied') {
                            showPermissionHelp();
                            return false;
                        }
                    }

                    // Request actual microphone access
                    const stream = await navigator.mediaDevices.getUserMedia({ 
                        audio: {
                            echoCancellation: true,
                            noiseSuppression: true,
                            autoGainControl: true
                        } 
                    });
                    
                    // Stop the stream immediately as we only needed permission
                    stream.getTracks().forEach(track => track.stop());
                    console.log('Microphone permission granted');
                    return true;
                } catch (err) {
                    console.error('Microphone permission denied:', err);
                    showPermissionHelp();
                    return false;
                }
            }

            function showPermissionHelp() {
                const helpText = `
                    <div style="text-align: left; line-height: 1.6;">
                        <h3>🔒 Microphone Permission Required</h3>
                        <p><strong>To enable voice input, please follow these steps:</strong></p>
                        
                        <h4>Option 1: VS Code Settings</h4>
                        <ol>
                            <li>Go to <strong>File → Preferences → Settings</strong></li>
                            <li>Search for <strong>"webview"</strong></li>
                            <li>Find <strong>"Security: Allow Scripts Webview"</strong></li>
                            <li>Ensure it's enabled</li>
                            <li>Restart VS Code</li>
                        </ol>
                        
                        <h4>Option 2: Windows Privacy Settings</h4>
                        <ol>
                            <li>Press <strong>Windows + I</strong></li>
                            <li>Go to <strong>Privacy & Security → Microphone</strong></li>
                            <li>Enable <strong>"Microphone access"</strong></li>
                            <li>Enable <strong>"Let apps access your microphone"</strong></li>
                            <li>Enable <strong>"Let desktop apps access your microphone"</strong></li>
                        </ol>
                        
                        <h4>Option 3: Browser Permissions (if applicable)</h4>
                        <ol>
                            <li>Look for a microphone icon in the address bar</li>
                            <li>Click it and select <strong>"Allow"</strong></li>
                            <li>Or go to browser settings and allow microphone for VS Code</li>
                        </ol>
                        
                        <p><strong>After making changes:</strong></p>
                        <ul>
                            <li>Close this panel</li>
                            <li>Reload VS Code window (Ctrl+Shift+P → "Reload Window")</li>
                            <li>Try voice input again</li>
                        </ul>
                    </div>
                `;
                
                const buttonsHtml = `
                    <div class="buttons" style="margin-top: 20px;">
                        <button class="button" id="retryPermission">Try Again</button>
                        <button class="button secondary" id="useTextInput">Use Text Input Instead</button>
                        <button class="button secondary" id="cancel">Cancel</button>
                    </div>
                `;
                
                document.querySelector('.voice-container').innerHTML = helpText + buttonsHtml;
                
                // Add event listeners for new buttons
                document.getElementById('retryPermission').addEventListener('click', function() {
                    location.reload();
                });
                
                document.getElementById('useTextInput').addEventListener('click', function() {
                    vscode.postMessage({
                        command: 'switchToText'
                    });
                });
                
                document.getElementById('cancel').addEventListener('click', function() {
                    vscode.postMessage({
                        command: 'voiceCancelled'
                    });
                });
            }

            // Initialize everything when page loads
            window.addEventListener('load', async function() {
                console.log('Voice input page loaded');
                
                // First check if speech recognition is supported
                if (!initSpeechRecognition()) {
                    return;
                }

                // Then request microphone permission
                document.getElementById('status').textContent = 'Requesting microphone permission...';
                const hasPermission = await requestMicrophonePermission();
                
                if (hasPermission) {
                    document.getElementById('status').textContent = 'Ready! Click the microphone to start speaking';
                } else {
                    document.getElementById('micButton').style.opacity = '0.5';
                    document.getElementById('micButton').style.cursor = 'not-allowed';
                }
            });

            // Event listeners
            document.getElementById('micButton').addEventListener('click', async function() {
                if (!recognition) {
                    document.getElementById('status').textContent = 
                        '❌ Speech recognition not available';
                    return;
                }

                if (isListening) {
                    recognition.stop();
                } else {
                    // Request permission again before starting
                    const hasPermission = await requestMicrophonePermission();
                    if (!hasPermission) {
                        return;
                    }

                    finalTranscript = '';
                    document.getElementById('transcript').textContent = 'Listening for your voice...';
                    document.getElementById('useText').disabled = true;
                    
                    try {
                        recognition.start();
                    } catch (err) {
                        console.error('Failed to start recognition:', err);
                        document.getElementById('status').textContent = 
                            '❌ Failed to start speech recognition. Please try again.';
                    }
                }
            });

            document.getElementById('useText').addEventListener('click', function() {
                const text = finalTranscript.trim();
                if (text) {
                    vscode.postMessage({
                        command: 'voiceResult',
                        text: text
                    });
                }
            });

            document.getElementById('cancel').addEventListener('click', function() {
                vscode.postMessage({
                    command: 'voiceCancelled'
                });
            });

            document.getElementById('retry').addEventListener('click', function() {
                finalTranscript = '';
                document.getElementById('transcript').textContent = 'Your speech will appear here...';
                document.getElementById('useText').disabled = true;
                if (recognition && !isListening) {
                    recognition.start();
                }
            });
        </script>
    </body>
    </html>`;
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
                        content: "You are a prompt enhancement specialist. Your task is to transform user prompts into clear, specific, and well-structured versions that will produce better results from AI models. Focus on clarity, specificity, and proper context while maintaining the original intent."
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
        throw new Error(`Failed to process prompt: ${error.message}`);
    }
}

function deactivate() {}

module.exports = {
    activate,
    deactivate
};