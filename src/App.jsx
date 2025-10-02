import React, { useState, useEffect, useCallback, useMemo } from 'react';
// Reverting to standard modular imports for better compatibility with modern bundlers like Vite/Rollup
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, onSnapshot } from 'firebase/firestore';

// --- CONFIGURATION START ---
// NOTE: These keys have been set to your live project IDs based on the image you provided.
// They are required for your GitHub deployment to work.

// Check for Canvas environment variables first
const canvasFirebaseConfig = typeof __firebase_config !== 'undefined' 
    ? JSON.parse(__firebase_config) : null;
const canvasAuthToken = typeof __initial_auth_token !== 'undefined' 
    ? __initial_auth_token : null;
const canvasAppId = typeof __app_id !== 'undefined' ? __app_id : 'default-canvas-app';

// Determine the configuration to use: prioritize Canvas config, fall back to YOUR live configuration.
const FIREBASE_CONFIG = canvasFirebaseConfig || {
    apiKey: "AIzaSyBjb3xtfwHTQgWumZF7x_5Uji496uv2U", // <-- YOUR LIVE KEY
    authDomain: "old-seoul-advent.firebaseapp.com",
    projectId: "old-seoul-advent", // <-- YOUR LIVE PROJECT ID
    storageBucket: "old-seoul-advent.appspot.com",
    messagingSenderId: "700121054211",
    appId: "1:700121054211:web:13c2792fd5d522ae376236",
};
const YOUR_PROJECT_ID = FIREBASE_CONFIG.projectId || 'default-project'; 

// All public data (advent boxes) are stored here for multi-user access.
// This is the full required path structure for public data in the Canvas environment.
const getBoxDocPath = (boxId) => {
    // The path must explicitly include all segments for public artifacts storage:
    // /artifacts/{appId}/public/data/adventBoxes/{boxId}
    return `artifacts/${canvasAppId}/public/data/adventBoxes/${boxId}`;
};

// --- THEME DEFINITIONS ---
// Themes for customization. Each theme defines its primary and secondary Tailwind colors.
const THEMES = {
    classic: { primary: 'red-600', secondary: 'green-600', text: 'white', bg: 'bg-red-900', name: 'Classic Noel' },
    winter: { primary: 'sky-400', secondary: 'blue-800', text: 'white', bg: 'bg-blue-900', name: 'Icy Winter' },
    gold: { primary: 'amber-400', secondary: 'yellow-700', text: 'zinc-900', bg: 'bg-zinc-800', name: 'Gold Sparkle' },
    forest: { primary: 'green-700', secondary: 'emerald-400', text: 'gray-100', bg: 'bg-green-950', name: 'Deep Forest' },
    candy: { primary: 'pink-400', secondary: 'white', text: 'pink-800', bg: 'bg-pink-100', name: 'Candy Cane' },
};

const THEME_IDS = Object.keys(THEMES);

const getTheme = (themeId) => THEMES[themeId] || THEMES.classic;

const getRandomThemeId = () => {
    const randomIndex = Math.floor(Math.random() * THEME_IDS.length);
    return THEME_IDS[randomIndex];
};

// --- UTILITY COMPONENTS ---

// Custom Modal component
const Modal = ({ title, children, theme, onClose }) => {
    const primary = theme?.primary || THEMES.classic.primary;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-70 z-50 flex items-center justify-center p-4">
            <div className={`bg-white rounded-xl shadow-2xl max-w-lg w-full transform transition-all duration-300`}>
                <div className={`p-4 rounded-t-xl bg-${primary} text-white flex justify-between items-center`}>
                    <h3 className="text-xl font-bold">{title}</h3>
                    <button onClick={onClose} className={`text-white hover:text-opacity-80 transition-opacity`}>
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                </div>
                <div className="p-6">
                    {children}
                </div>
            </div>
        </div>
    );
};

// A notification component (replaces alert())
const Notification = ({ message, onClose, theme }) => {
    const primary = theme?.primary || THEMES.classic.primary;
    const secondary = theme?.secondary || THEMES.classic.secondary;

    useEffect(() => {
        const timer = setTimeout(onClose, 4000);
        return () => clearTimeout(timer);
    }, [onClose]);

    return (
        <div className="fixed bottom-4 right-4 z-50 p-4 rounded-lg shadow-xl bg-white border-b-4 border-l-4 border-r-4 border-t-4 border-opacity-70"
            style={{ borderColor: `var(--tw-border-${primary})` }}>
            <div className={`text-${secondary} font-semibold flex items-center`}>
                <svg className="w-6 h-6 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                {message}
            </div>
            <button onClick={onClose} className="absolute top-1 right-1 text-gray-500 hover:text-gray-700">
                &times;
            </button>
        </div>
    );
};

// --- CORE APPLICATION COMPONENTS ---

const DoorModal = ({ doorNumber, content, mode, theme, onClose, onSave }) => {
    const [tempContent, setTempContent] = useState(content?.text || '');
    const [contentType, setContentType] = useState(content?.type || 'message');
    const [notification, setNotification] = useState(null);

    // Ensure theme colors are defined using fallbacks
    const primary = theme?.primary || THEMES.classic.primary;
    const secondary = theme?.secondary || THEMES.classic.secondary;

    const handleSave = () => {
        if (!tempContent.trim()) {
            setNotification({ message: 'Content cannot be empty!' });
            return;
        }

        const newContent = {
            type: contentType,
            text: tempContent.trim(),
        };

        onSave(doorNumber, newContent);
        setNotification({ message: `Door ${doorNumber} content saved!` });
    };

    const handleCopy = () => {
        const input = document.createElement('textarea');
        input.value = content.text;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        setNotification({ message: 'Content copied to clipboard!' });
    };

    const renderContent = () => {
        if (!content || !content.text) {
            return <p className="text-gray-500 italic">No message recorded for this day yet.</p>;
        }

        switch (content.type) {
            case 'message':
                return <p className="whitespace-pre-wrap text-gray-800">{content.text}</p>;
            case 'link':
                return (
                    <div className="space-y-3">
                        <a href={content.text} target="_blank" rel="noopener noreferrer" 
                           className={`text-${primary} font-medium hover:text-${secondary} transition-colors break-words`}>
                            Open Link
                        </a>
                        <button onClick={handleCopy} className={`block w-full text-sm font-semibold py-2 px-4 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors`}>
                            Copy Link
                        </button>
                    </div>
                );
            case 'image':
                return (
                    <div className="space-y-3">
                        <img 
                            src={content.text} 
                            alt={`Day ${doorNumber} content`} 
                            className="w-full max-h-80 object-contain rounded-lg shadow-md" 
                            onError={(e) => { e.target.onerror = null; e.target.src="https://placehold.co/400x200/cccccc/333333?text=Image+Load+Error"; }}
                        />
                        <button onClick={handleCopy} className={`block w-full text-sm font-semibold py-2 px-4 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors`}>
                            Copy Image URL
                        </button>
                    </div>
                );
            default:
                return <p className="text-gray-500">Unsupported content type.</p>;
        }
    };

    return (
        <>
            <Modal title={`Door ${doorNumber}`} theme={theme} onClose={onClose}>
                {mode === 'creator' ? (
                    <div className="space-y-4">
                        <label className="block text-sm font-medium text-gray-700">Content Type</label>
                        <select 
                            value={contentType} 
                            onChange={(e) => setContentType(e.target.value)} 
                            className="block w-full p-2 border border-gray-300 rounded-lg shadow-sm focus:ring-opacity-50 focus:border-opacity-50"
                            style={{ 
                                borderColor: `var(--tw-border-${primary})`, 
                                outlineColor: `var(--tw-outline-${primary})` 
                            }}
                        >
                            <option value="message">Message (Text)</option>
                            <option value="link">Link (URL)</option>
                            <option value="image">Image (URL)</option>
                        </select>

                        <label className="block text-sm font-medium text-gray-700 mt-4">Content</label>
                        <textarea
                            value={tempContent}
                            onChange={(e) => setTempContent(e.target.value)}
                            placeholder={contentType === 'message' ? "Write your personal message here..." : "Paste the URL here..."}
                            rows={contentType === 'message' ? 5 : 2}
                            className="block w-full p-3 border border-gray-300 rounded-lg shadow-sm focus:ring-opacity-50 focus:border-opacity-50 resize-none text-gray-900"
                            style={{ 
                                borderColor: `var(--tw-border-${primary})`, 
                                outlineColor: `var(--tw-outline-${primary})` 
                            }}
                        />
                        <button 
                            onClick={handleSave} 
                            className={`w-full py-3 mt-4 text-lg font-semibold text-white rounded-lg shadow-md transition-all duration-200 
                                bg-${secondary} hover:bg-opacity-90 active:scale-[.99]`}
                        >
                            Save Content
                        </button>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {renderContent()}
                        <div className="text-sm text-gray-500 pt-2 border-t mt-4">
                            <p>Opened on: {new Date().toLocaleDateString()}</p>
                        </div>
                    </div>
                )}
            </Modal>
            {notification && <Notification message={notification.message} onClose={() => setNotification(null)} theme={theme} />}
        </>
    );
};


const Door = ({ doorNumber, content, isLocked, isToday, mode, theme, onClick }) => {
    // Ensure theme colors are defined using fallbacks
    const primary = theme?.primary || THEMES.classic.primary;
    const secondary = theme?.secondary || THEMES.classic.secondary;
    const text = theme?.text || THEMES.classic.text;

    const baseClasses = `relative flex items-center justify-center aspect-square rounded-xl shadow-lg cursor-pointer transition-all duration-300 transform hover:scale-[1.03] active:scale-[0.98] border-4`;
    let dynamicClasses = '';

    if (mode === 'creator') {
        dynamicClasses = `bg-${primary} border-${secondary} hover:shadow-2xl`;
    } else if (isLocked) {
        dynamicClasses = `bg-gray-600 border-gray-700 cursor-not-allowed opacity-70`;
    } else if (!content || !content.text) {
        // Unlocked but empty (for recipient)
        dynamicClasses = `bg-${primary} border-${secondary} hover:shadow-xl`;
    } else {
        // Unlocked and has content (for recipient)
        dynamicClasses = `bg-${secondary} border-${primary} hover:shadow-2xl`;
    }
    
    const isClickable = mode === 'creator' || !isLocked;
    
    return (
        <div 
            className={`${baseClasses} ${dynamicClasses} ${isClickable ? '' : 'pointer-events-none'}`}
            onClick={isClickable ? onClick : null}
        >
            <span className={`text-4xl font-extrabold select-none opacity-90 text-${text}`}>{doorNumber}</span>
            {isLocked && mode === 'viewer' && (
                <svg className="absolute w-8 h-8 text-white opacity-80" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path fillRule="evenodd" d="M10 2a8 8 0 100 16 8 8 0 000-16zM6 9a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm3 4a1 1 0 102 0v-1a1 1 0 10-2 0v1z" clipRule="evenodd"></path></svg>
            )}
             {isToday && mode === 'viewer' && !isLocked && (
                <span className="absolute top-1 right-1 text-xs font-bold bg-white text-red-600 px-2 rounded-full shadow">TODAY</span>
            )}
        </div>
    );
};


// --- MAIN APP LOGIC ---

// Helper to create a new box with a unique ID
const createNewBoxData = (userId) => {
    // Generate a simple unique ID
    const newId = Math.random().toString(36).substring(2, 9);
    const randomThemeId = getRandomThemeId();
    
    return {
        id: newId,
        title: "My Digital Advent Box",
        recipient: "Your Friend",
        themeId: randomThemeId,
        createdAt: new Date().toISOString(),
        createdBy: userId,
        // Initialize 24 empty content slots
        content: Array(24).fill(null).map((_, i) => ({ 
            door: i + 1, 
            type: 'message', 
            text: '' 
        })),
    };
};

const AdventBoxApp = () => {
    const [db, setDb] = useState(null);
    const [auth, setAuth] = useState(null);
    const [userId, setUserId] = useState(null);
    const [boxData, setBoxData] = useState(null);
    const [boxId, setBoxId] = useState(null);
    const [mode, setMode] = useState('landing'); // 'landing', 'creator', 'viewer'
    const [selectedDoor, setSelectedDoor] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState(null);
    // Initialize random theme only on the first render
    const [landingThemeId, setLandingThemeId] = useState(() => getRandomThemeId()); 

    const isBoxCreator = boxData && userId && boxData.createdBy === userId;

    // --- Firebase Initialization and Auth ---
    useEffect(() => {
        try {
            const app = initializeApp(FIREBASE_CONFIG);
            const firestore = getFirestore(app);
            const authInstance = getAuth(app);
            
            setDb(firestore);
            setAuth(authInstance);

            // Set up Auth State Listener
            const unsubscribe = onAuthStateChanged(authInstance, (user) => {
                if (user) {
                    setUserId(user.uid);
                } else {
                    // Sign in anonymously if not authenticated
                    signInAnonymously(authInstance).then(anonUser => {
                         setUserId(anonUser.user.uid);
                    }).catch(e => {
                        console.error("Firebase sign-in failed:", e);
                        setError("Failed to initialize authentication.");
                    });
                }
            });

            return () => unsubscribe();
        } catch (e) {
            console.error("Firebase initialization failed:", e);
            setError("Failed to initialize Firebase services. Check console for details.");
        }
    }, []);

    // --- Routing & State Management ---

    const getHashId = useCallback(() => {
        const hash = window.location.hash;
        if (hash.startsWith('#/box/')) {
            return hash.substring(6);
        }
        return null;
    }, []);

    const navigateToBox = useCallback((id) => {
        window.location.hash = `/box/${id}`;
    }, []);

    const navigateToLanding = useCallback(() => {
        window.location.hash = `/`;
    }, []);

    useEffect(() => {
        const handleHashChange = () => {
            const newBoxId = getHashId();
            if (newBoxId) {
                setBoxId(newBoxId);
            } else {
                setBoxId(null);
                setBoxData(null);
                setMode('landing');
                // The landingThemeId is stable, so we don't need to reset it here, 
                // but we can set a new one to force a visual change if we return to landing
                setLandingThemeId(getRandomThemeId()); 
            }
        };

        window.addEventListener('hashchange', handleHashChange);
        // Initial check
        handleHashChange();

        return () => window.removeEventListener('hashchange', handleHashChange);
    }, [getHashId]);


    // --- Firestore Data Fetching ---
    useEffect(() => {
        if (!db || !boxId || !userId) return;

        // Use the full path for doc reference
        const docRef = doc(db, getBoxDocPath(boxId));
        
        // Use onSnapshot for real-time updates
        const unsubscribe = onSnapshot(docRef, (docSnap) => {
            if (docSnap.exists()) {
                const data = docSnap.data();
                setBoxData(data);
                
                // Determine mode based on creator ID
                if (data.createdBy === userId) {
                    setMode('creator');
                } else {
                    setMode('viewer');
                }
            } else {
                // If ID is in URL but box doesn't exist, allow creation (creator mode)
                console.log("Document does not exist. Initializing creation mode.");
                const newBox = createNewBoxData(userId);
                setBoxData({ ...newBox, id: boxId }); // Use ID from hash
                setMode('creator');
            }
        }, (e) => {
            console.error("Firestore onSnapshot error:", e);
            setError("Could not load data. Check permissions or network.");
            navigateToLanding();
        });

        return () => unsubscribe();
    }, [db, boxId, userId, navigateToLanding]);


    // --- Data Handlers ---

    const startNewBox = useCallback(async () => {
        if (!userId || !db) return; // Wait for authentication and DB initialization
        
        const newBox = createNewBoxData(userId);
        // Use the full path for doc reference
        const docRef = doc(db, getBoxDocPath(newBox.id));

        try {
            await setDoc(docRef, newBox);
            navigateToBox(newBox.id);
            // setBoxData will be updated by the onSnapshot listener
        } catch (e) {
            console.error("Error creating new box:", e);
            setError("Failed to save the new box. Please try again.");
        }
    }, [db, userId, navigateToBox]);

    const handleDoorSave = useCallback(async (doorNumber, newContent) => {
        if (!isBoxCreator || !db || !boxId) return;

        setIsSaving(true);
        try {
            const docRef = doc(db, getBoxDocPath(boxId));
            
            // 1. Get current box content
            const boxSnapshot = await getDoc(docRef);
            if (!boxSnapshot.exists()) return;
            
            const currentContent = boxSnapshot.data().content || [];

            // 2. Find and update the door content
            const updatedContent = currentContent.map(item => 
                item.door === doorNumber ? { ...item, ...newContent } : item
            );
            
            // 3. Update the document in Firestore
            await setDoc(docRef, { content: updatedContent }, { merge: true });

        } catch (e) {
            console.error("Error saving door content:", e);
            setError("Failed to save door content. Please check your inputs.");
        } finally {
            setIsSaving(false);
            setSelectedDoor(null); // Close modal on save
        }
    }, [isBoxCreator, db, boxId]);


    const handleHeaderUpdate = useCallback(async (field, value) => {
        if (!isBoxCreator || !db || !boxId || isSaving) return;

        setIsSaving(true);
        try {
            const docRef = doc(db, getBoxDocPath(boxId));
            await setDoc(docRef, { [field]: value }, { merge: true });
        } catch (e) {
            console.error(`Error updating ${field}:`, e);
        } finally {
            setIsSaving(false);
        }
    }, [isBoxCreator, db, boxId, isSaving]);

    
    // --- Render Logic ---

    const renderLanding = useMemo(() => {
        const theme = getTheme(landingThemeId);
        
        return (
            <div className={`flex flex-col items-center justify-center min-h-screen p-4 transition-colors duration-500 ${theme.bg}`}>
                <h1 className={`text-6xl font-extrabold mb-8 text-${theme.primary} drop-shadow-lg text-center`}>
                    Digital Advent Box
                </h1>
                <p className={`text-xl mb-12 text-${theme.text} opacity-80 text-center max-w-md`}>
                    Create a personalized advent calendar and send the unique link to a friend to open, one day at a time!
                </p>
                <button
                    onClick={startNewBox}
                    disabled={!userId}
                    className={`text-xl font-bold py-4 px-10 rounded-full shadow-2xl transition-all duration-300 transform 
                        bg-${theme.secondary} text-${theme.text} hover:scale-[1.05] hover:shadow-3xl active:scale-[0.98] 
                        disabled:opacity-50 disabled:cursor-not-allowed`}
                >
                    {userId ? 'Start a New Box' : 'Loading...'}
                </button>
                <p className="mt-8 text-sm text-gray-300 opacity-60">
                    Your unique user ID: {userId || 'Authenticating...'}
                </p>
                {error && <p className="mt-4 text-red-400 font-medium">{error}</p>}
            </div>
        );
    }, [userId, startNewBox, error, landingThemeId]);


    const renderBox = useMemo(() => {
        if (!boxData || !boxData.content) {
            return (
                <div className="flex items-center justify-center min-h-screen text-gray-500">
                    <p>Loading Box Data...</p>
                </div>
            );
        }
        
        const today = new Date();
        const currentDay = today.getMonth() === 11 ? today.getDate() : 99; // Set to 99 if not December
        
        const currentTheme = getTheme(boxData.themeId || 'classic');
        const primary = currentTheme.primary;
        const secondary = currentTheme.secondary;
        const text = currentTheme.text;
        
        const days = Array.from({ length: 24 }, (_, i) => i + 1);

        const handleDoorClick = (doorNumber, content) => {
            const isLocked = mode === 'viewer' && doorNumber > currentDay;
            if (!isLocked) {
                setSelectedDoor({ doorNumber, content });
            }
        };

        const handleThemeChange = (e) => {
             handleHeaderUpdate('themeId', e.target.value);
        };

        return (
            <div className={`min-h-screen p-6 transition-colors duration-500 ${currentTheme.bg}`}>
                <div className="max-w-4xl mx-auto">
                    {/* Header */}
                    <div className="mb-8 text-center bg-white bg-opacity-10 backdrop-blur-sm p-6 rounded-xl shadow-lg">
                        <h1 className={`text-4xl sm:text-5xl font-extrabold mb-2 text-${primary} drop-shadow`}>
                            {boxData.title}
                        </h1>
                        <p className={`text-xl text-${text} opacity-90`}>
                            {mode === 'creator' ? 'For:' : 'To:'} {boxData.recipient}
                        </p>
                        <p className="mt-2 text-sm text-gray-300 opacity-70">
                            Box ID: {boxId} 
                            {isSaving && <span className="ml-2 text-yellow-400"> (Saving...)</span>}
                        </p>
                    </div>


                    {/* Creator/Viewer Mode Content */}
                    {mode === 'creator' ? (
                        <div className="mb-8 p-6 bg-white bg-opacity-10 backdrop-blur-sm rounded-xl shadow-lg space-y-4">
                            <h2 className={`text-2xl font-bold text-${secondary} mb-4`}>Creator Tools</h2>
                            
                            {/* Title/Recipient Inputs */}
                            <div className="grid sm:grid-cols-2 gap-4">
                                <div>
                                    <label className={`block text-sm font-medium text-${text}`}>Box Title</label>
                                    <input 
                                        type="text" 
                                        value={boxData.title} 
                                        onChange={(e) => setBoxData(prev => ({ ...prev, title: e.target.value }))}
                                        onBlur={(e) => handleHeaderUpdate('title', e.target.value)}
                                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2 text-gray-900" 
                                    />
                                </div>
                                <div>
                                    <label className={`block text-sm font-medium text-${text}`}>Recipient Name</label>
                                    <input 
                                        type="text" 
                                        value={boxData.recipient} 
                                        onChange={(e) => setBoxData(prev => ({ ...prev, recipient: e.target.value }))}
                                        onBlur={(e) => handleHeaderUpdate('recipient', e.target.value)}
                                        className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2 text-gray-900" 
                                    />
                                </div>
                            </div>
                            
                            {/* Theme Selector */}
                             <div className="pt-4">
                                <label className={`block text-sm font-medium text-${text}`}>Select Theme</label>
                                <select 
                                    value={boxData.themeId} 
                                    onChange={handleThemeChange} 
                                    className="block w-full sm:w-1/2 mt-1 p-2 border border-gray-300 rounded-lg shadow-sm text-gray-900"
                                >
                                    {THEME_IDS.map(id => (
                                        <option key={id} value={id}>{THEMES[id].name}</option>
                                    ))}
                                </select>
                            </div>
                            
                            <p className="text-sm text-gray-300 pt-2">Click on any door to add a message, link, or image URL!</p>
                        </div>
                    ) : (
                        <div className="mb-8 p-4 text-center">
                            <p className={`text-xl font-medium text-${text} opacity-90`}>
                                Today is Day {currentDay} of December. 
                                Open your available doors below!
                            </p>
                        </div>
                    )}

                    {/* Advent Calendar Grid */}
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-4 p-4 rounded-xl shadow-2xl bg-white bg-opacity-20 backdrop-blur-sm">
                        {days.map(day => {
                            const doorContent = boxData.content.find(c => c.door === day);
                            const isLocked = day > currentDay; // Locked if date is in the future
                            const isToday = day === currentDay;

                            return (
                                <Door
                                    key={day}
                                    doorNumber={day}
                                    content={doorContent}
                                    isLocked={mode === 'viewer' ? isLocked : false}
                                    isToday={isToday}
                                    mode={mode}
                                    theme={currentTheme}
                                    onClick={() => handleDoorClick(day, doorContent)}
                                />
                            );
                        })}
                    </div>
                </div>

                {/* Door Content Modal */}
                {selectedDoor && (
                    <DoorModal 
                        doorNumber={selectedDoor.doorNumber}
                        content={selectedDoor.content}
                        mode={mode}
                        theme={currentTheme}
                        onClose={() => setSelectedDoor(null)}
                        onSave={handleDoorSave}
                    />
                )}
            </div>
        );
    }, [boxData, mode, boxId, isSaving, handleDoorSave, handleHeaderUpdate, userId, navigateToLanding]);


    // --- Main App Renderer ---
    return (
        <div className="min-h-screen antialiased font-sans">
            {mode === 'landing' ? renderLanding : renderBox}
        </div>
    );
};

export default AdventBoxApp;
