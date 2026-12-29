import React, { useState } from "react";
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCog } from '@fortawesome/free-solid-svg-icons';
import { useNavigate } from "react-router-dom";
import { useMe } from "../routes/RequireAuth";
import { signOut } from "../api/client";

// The backend sends only the Drive links this user may open (see GET /api/me):
// teachers get their own subjects, admins get the master folder.
const SubjectDrive = () => {
    const navigate = useNavigate();
    const { user, subjects, masterDriveUrl } = useMe();
    const isFullDriveUser = user.role === 'admin';
    const [subject, setSubject] = useState(subjects[0]?.name || '');
    const [showAdminMenu, setShowAdminMenu] = useState(false);

    const onSignOut = () => {
        signOut();
        navigate('/');
    };

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            height: '100vh',
            width: '100%',
            position: 'relative'
        }}>
            <button
                onClick={onSignOut}
                style={{
                    position: 'absolute', top: '10px', left: '10px',
                    background: 'none', border: '1px solid #ccc', borderRadius: '6px',
                    padding: '6px 12px', cursor: 'pointer', fontSize: '14px'
                }}
            >
                Sign out
            </button>

            {/* ⚙️ Gear icon (Only for Full Drive users) */}
            {isFullDriveUser && (
                <div style={{ position: 'absolute', top: '10px', right: '10px' }}>
                    <FontAwesomeIcon
                        icon={faCog}
                        style={{ color: '#b80b92', fontSize: '24px', cursor: 'pointer' }}
                        onClick={() => setShowAdminMenu(prev => !prev)}
                    />
                    {showAdminMenu && (
                        <div
                            style={{
                                marginTop: '8px',
                                backgroundColor: '#fff',
                                border: '1px solid #ccc',
                                borderRadius: '6px',
                                padding: '6px 12px',
                                fontSize: '14px',
                                fontWeight: 'bold',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                                boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                            }}
                            onClick={() => navigate('/users')}
                        >
                            Admin
                        </div>
                    )}
                </div>
            )}

            {/* Dropdown + Title (only for non-Full Drive users) */}
            {!isFullDriveUser && (
                <>
                    <h1 style={{
                        marginBottom: '20px',
                        fontSize: '24px',
                        fontWeight: 'bold'
                    }}>
                        Select Your Subject
                    </h1>

                    <select
                        onChange={(e) => setSubject(e.target.value)}
                        value={subject}
                        style={{
                            padding: '12px 24px',
                            fontSize: '16px',
                            backgroundColor: '#f2f2f2',
                            color: '#222',
                            border: 'none',
                            borderRadius: '8px',
                            fontWeight: 'bold',
                            cursor: 'pointer',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                            transition: 'all 0.3s ease',
                            margin: '10px 0'
                        }}
                    >
                        {subjects.map((s) => (
                            <option key={s.name} value={s.name}>
                                {s.name}
                            </option>
                        ))}
                    </select>
                </>
            )}

            {/* Button */}
            <button
                onClick={() => {
                    if (isFullDriveUser) {
                        if (!masterDriveUrl) {
                            alert('The master Drive link has not been set up yet.');
                            return;
                        }
                        window.open(masterDriveUrl, '_blank', 'noopener');
                        return;
                    }

                    if (subject === '') {
                        alert('Please select a subject');
                        return;
                    }
                    const link = subjects.find((s) => s.name === subject);
                    if (!link) {
                        alert('Drive link not found for selected subject');
                        return;
                    }
                    window.open(link.driveUrl, '_blank', 'noopener');
                }}
                style={{
                    padding: '18px 36px',
                    fontSize: '20px',
                    backgroundColor: '#b80b92',
                    color: 'white',
                    border: 'none',
                    borderRadius: '12px',
                    cursor: 'pointer',
                    boxShadow: '0 4px 8px rgba(0,0,0,0.2)',
                    transition: 'all 0.3s ease',
                    margin: '20px 0'
                }}
            >
                Access {isFullDriveUser ? 'Curriculum' : `${subject} Curriculum`}
            </button>
        </div>
    );
}

export default SubjectDrive;