import React, { useState, useRef } from 'react';
import {
    MessageSquare,
    Users,
    Send,
    History,
    AlertCircle,
    CheckCircle,
    Search,
    Plus,
    Trash2,
    Clock,
    StickyNote,
    X,
    Sparkles,
    PhoneCall,
    UserCheck,
    UserX,
    Smartphone
} from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import { sendHubtelSms, formatGhanaPhone, isRealParentPhone } from '../utils/sms';
import { useCurrency } from '../contexts/CurrencyContext';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Loading from './Loading';

interface Notice {
    id: string;
    title: string;
    message: string;
    priority: 'Normal' | 'Urgent';
    audience: 'All Staff' | 'Teaching Staff' | 'Admins Only' | 'All Students' | 'Specific Teacher';
    date: string;
    author_id: string;
    target_user_id?: string;
    created_at?: string;
    author?: {
        full_name: string;
    };
}

interface MessageLog {
    id: string;
    date: string;
    type: string;
    recipient: string;
    content: string;
    status: 'Delivered' | 'Failed' | 'Pending';
}

// --- Fetch Functions ---

const fetchSMSBalance = async (schoolId: string) => {
    const { data } = await supabase.from('schools').select('sms_balance').eq('id', schoolId).single();
    return data?.sms_balance || 0;
};

const fetchNotices = async (schoolId: string, currentUser: any) => {
    // 1. Fetch from app_notifications (master_schema_v1.sql standard)
    const { data } = await supabase
        .from('app_notifications')
        .select(`
            id,
            school_id,
            sender_id,
            title,
            message,
            category,
            target_audience,
            target_class,
            created_at,
            author:sender_id (full_name)
        `)
        .eq('school_id', schoolId)
        .order('created_at', { ascending: false });

    return data?.map((n: any) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        priority: n.category === 'Urgent' ? 'Urgent' : 'Normal',
        audience: n.target_audience === 'Teachers Only' ? 'Teaching Staff'
            : n.target_audience === 'Parents Only' ? 'All Students'
            : n.target_audience || 'All Staff',
        date: n.created_at ? n.created_at.split('T')[0] : '',
        created_at: n.created_at,
        author_id: n.sender_id,
        author: n.author
    })) || [];
};

const fetchClasses = async (schoolId: string) => {
    const { data } = await supabase.from('classes').select('name').eq('school_id', schoolId).order('name');
    if (data && data.length > 0) return data.map(c => c.name);
    return [];
};

const fetchTeachers = async (schoolId: string) => {
    const { data } = await supabase
        .from('profiles')
        .select('id, full_name')
        .eq('school_id', schoolId)
        .eq('role', 'teacher')
        .order('full_name');
    return data || [];
};

const fetchSchoolName = async (schoolId: string) => {
    const { data } = await supabase.from('schools').select('name').eq('id', schoolId).single();
    return data?.name || '';
};

const fetchMessageHistory = async (schoolId: string) => {
    const { data } = await supabase.from('message_logs').select('*').eq('school_id', schoolId).order('created_at', { ascending: false });
    return data || [];
};

const searchStudents = async (schoolId: string, query: string) => {
    if (query.length < 2) return [];
    const { data } = await supabase
        .from('students')
        .select('id, name, class, parent_phone')
        .eq('school_id', schoolId)
        .ilike('name', `%${query}%`)
        .limit(5);
    return data || [];
};


const Communication = ({ currentUser }: { currentUser: any }) => {
    const [activeTab, setActiveTab] = useState('notices');
    const isTeacher = currentUser.role === 'teacher';
    const schoolId = currentUser?.school_id;

    // We can fetch balance here to share, or inside ComposeSMS. Sharing is nice for header maybe?
    // But original code passed it down.
    const { data: smsBalance = 0 } = useQuery({
        queryKey: ['smsBalance', schoolId],
        queryFn: () => fetchSMSBalance(schoolId),
        enabled: !!schoolId
    });

    return (
        <div className="p-4 md:p-8 space-y-6 md:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-full overflow-hidden">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-800">Communication Hub</h1>
                    <p className="text-slate-500 text-sm">Manage notices and announcements.</p>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex space-x-2 bg-slate-100 p-1 rounded-xl w-full md:w-fit overflow-x-auto no-scrollbar">
                <button
                    onClick={() => setActiveTab('notices')}
                    className={`flex-1 md:flex-none px-4 md:px-6 py-2.5 rounded-lg text-sm font-bold transition-all duration-200 flex items-center justify-center gap-2 whitespace-nowrap ${activeTab === 'notices' ? 'bg-white text-primary-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                    <StickyNote className="h-4 w-4" /> <span className="hidden sm:inline">Digital Notice Board</span><span className="sm:hidden">Notices</span>
                </button>
                {!isTeacher && (
                    <>
                        <button
                            onClick={() => setActiveTab('sms')}
                            className={`flex-1 md:flex-none px-4 md:px-6 py-2.5 rounded-lg text-sm font-bold transition-all duration-200 flex items-center justify-center gap-2 whitespace-nowrap ${activeTab === 'sms' ? 'bg-white text-primary-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                            <MessageSquare className="h-4 w-4" /> SMS Blast
                        </button>
                        <button
                            onClick={() => setActiveTab('history')}
                            className={`flex-1 md:flex-none px-4 md:px-6 py-2.5 rounded-lg text-sm font-bold transition-all duration-200 flex items-center justify-center gap-2 whitespace-nowrap ${activeTab === 'history' ? 'bg-white text-primary-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                        >
                            <History className="h-4 w-4" /> History
                        </button>
                    </>
                )}
            </div>

            {/* Content Area */}
            <div className="min-h-[400px]">
                {activeTab === 'notices' && <NoticeBoard isTeacher={isTeacher} currentUser={currentUser} />}
                {activeTab === 'sms' && !isTeacher && <ComposeSMS balance={smsBalance} currentUser={currentUser} />}
                {activeTab === 'history' && !isTeacher && <HistoryTable currentUser={currentUser} />}
            </div>
        </div>
    );
};

// --- SUB-COMPONENTS ---

const ComposeSMS = ({ balance, currentUser }: { balance: number, currentUser: any }) => {
    const { currency } = useCurrency();
    const queryClient = useQueryClient();
    const schoolId = currentUser?.school_id;

    const [recipient, setRecipient] = useState('Debtors');
    const [message, setMessage] = useState('');
    const [selectedClass, setSelectedClass] = useState('');
    const [targetStudentSearch, setTargetStudentSearch] = useState('');
    const [selectedStudent, setSelectedStudent] = useState<any>(null);
    const [testPhoneNumber, setTestPhoneNumber] = useState('');
    const [limitToOneSms, setLimitToOneSms] = useState(true);
    const [showPreview, setShowPreview] = useState(false);

    const textAreaRef = useRef<HTMLTextAreaElement>(null);

    // Queries
    const { data: classes = [] } = useQuery({
        queryKey: ['classNames', schoolId],
        queryFn: () => fetchClasses(schoolId!),
        enabled: !!schoolId
    });

    const { data: schoolName = '' } = useQuery({
        queryKey: ['schoolName', schoolId],
        queryFn: async () => {
            if (currentUser.school_name) return currentUser.school_name;
            return fetchSchoolName(schoolId);
        },
        enabled: !!schoolId
    });

    const { data: studentSearchResults = [], isFetching: searchingStudent } = useQuery({
        queryKey: ['studentSearch', schoolId, targetStudentSearch],
        queryFn: () => searchStudents(schoolId, targetStudentSearch),
        enabled: !!schoolId && targetStudentSearch.length >= 2
    });

    // Auto-select first class
    if (!selectedClass && classes.length > 0) setSelectedClass(classes[0]);

    // Live Audience Count Query (counts total vs valid real phone numbers)
    const { data: audienceStats = { total: 0, valid: 0, missing: 0 }, isFetching: countingAudience } = useQuery({
        queryKey: ['audienceStats', schoolId, recipient, selectedClass, selectedStudent?.id, testPhoneNumber],
        queryFn: async () => {
            if (!schoolId) return { total: 0, valid: 0, missing: 0 };

            if (recipient === 'Test Phone') {
                const isValid = isRealParentPhone(testPhoneNumber);
                return {
                    total: testPhoneNumber ? 1 : 0,
                    valid: isValid ? 1 : 0,
                    missing: testPhoneNumber && !isValid ? 1 : 0
                };
            }

            if (recipient === 'Single Student') {
                if (!selectedStudent) return { total: 0, valid: 0, missing: 0 };
                const isValid = isRealParentPhone(selectedStudent.parent_phone);
                return {
                    total: 1,
                    valid: isValid ? 1 : 0,
                    missing: isValid ? 0 : 1
                };
            }

            if (recipient === 'Teachers') {
                const { data } = await supabase
                    .from('profiles')
                    .select('phone_number')
                    .eq('school_id', schoolId)
                    .eq('role', 'teacher');
                const list = data || [];
                const validCount = list.filter((t: any) => isRealParentPhone(t.phone_number)).length;
                return {
                    total: list.length,
                    valid: validCount,
                    missing: list.length - validCount
                };
            }

            // Student-based audiences: Debtors, All Parents, Results, Specific Class
            let query = supabase
                .from('students')
                .select('parent_phone, balance')
                .eq('school_id', schoolId);

            if (recipient === 'Debtors') {
                query = query.gt('balance', 0);
            } else if (recipient === 'Specific Class' && selectedClass) {
                query = query.eq('class', selectedClass);
            }

            const { data } = await query;
            const list = data || [];
            const validCount = list.filter((s: any) => isRealParentPhone(s.parent_phone)).length;
            return {
                total: list.length,
                valid: validCount,
                missing: list.length - validCount
            };
        },
        enabled: !!schoolId
    });

    // Test SMS Mutation
    const sendTestSMSMutation = useMutation({
        mutationFn: async () => {
            if (!message.trim()) throw new Error("Please type a message first.");
            if (!testPhoneNumber.trim()) throw new Error("Please enter a test phone number.");
            if (!isRealParentPhone(testPhoneNumber)) {
                throw new Error("Invalid Ghana phone number (use format e.g. 0502560760).");
            }
            if (balance < 1) throw new Error("Insufficient SMS Balance.");

            const PORTAL_LINK = 'https://base16.sixzones.com/login';
            let testMessage = message;
            testMessage = testMessage.split('{Parent Name}').join('Test Parent');
            testMessage = testMessage.split('{Student Name}').join('Test Student');
            testMessage = testMessage.split('{Student ID}').join('2026TEST01');
            testMessage = testMessage.split('{PIN}').join('1234');
            testMessage = testMessage.split('{Balance}').join('500');
            testMessage = testMessage.split('{Due Date}').join('Month End');
            testMessage = testMessage.split('{Total Score}').join('450/500');
            testMessage = testMessage.split('{Position}').join('1st');
            testMessage = testMessage.split('{Link}').join(PORTAL_LINK);

            await sendHubtelSms({
                recipients: [{ phone: testPhoneNumber }],
                message: testMessage,
                schoolName
            });

            await supabase.rpc('deduct_sms_credits', { p_school_id: schoolId, p_count: 1 });

            await supabase.from('message_logs').insert({
                school_id: schoolId,
                date: new Date().toISOString().split('T')[0],
                type: 'Test SMS',
                recipient: testPhoneNumber,
                content: testMessage,
                status: 'Delivered'
            });

            return testPhoneNumber;
        },
        onSuccess: (target) => {
            alert(`Test SMS sent successfully to ${target}!`);
            queryClient.invalidateQueries({ queryKey: ['smsBalance', schoolId] });
            queryClient.invalidateQueries({ queryKey: ['messageHistory', schoolId] });
        },
        onError: (error: any) => {
            alert("Error sending Test SMS: " + (error.message || "Unknown error"));
        }
    });

    // Blast Mutation
    const sendSMSMutation = useMutation({
        mutationFn: async () => {
            if (!message.trim()) throw new Error("Message is empty");
            if (balance < 1) throw new Error("Insufficient SMS Balance.");
            if (recipient === 'Single Student' && !selectedStudent) throw new Error("Please select a student first.");
            if (recipient === 'Test Phone') {
                if (!testPhoneNumber) throw new Error("Please enter a test phone number.");
                return sendTestSMSMutation.mutateAsync();
            }

            // 1. Fetch Recipients
            let recipientsData: any[] = [];
            const cleanPhone = (p: string) => p?.replace(/\s+/g, '') || '';
            const PORTAL_LINK = 'https://base16.sixzones.com/login';

            if (recipient === 'Debtors') {
                const { data } = await supabase
                    .from('students')
                    .select('parent_phone, parent_name, name, balance, admission_no, id, pin')
                    .gt('balance', 0)
                    .eq('school_id', schoolId)
                    .neq('parent_phone', null);

                recipientsData = data?.map((d: any) => ({
                    phone: cleanPhone(d.parent_phone),
                    vars: {
                        '{Parent Name}': d.parent_name || 'Parent',
                        '{Student Name}': d.name || 'Student',
                        '{Student ID}': d.admission_no || d.id?.substring(0, 8).toUpperCase(),
                        '{PIN}': d.pin || 'N/A',
                        '{Balance}': d.balance,
                        '{Due Date}': 'Month End',
                        '{Link}': PORTAL_LINK
                    }
                })) || [];
            } else if (recipient === 'All Parents' || recipient === 'Results') {
                const { data } = await supabase
                    .from('students')
                    .select('parent_phone, parent_name, name, admission_no, id, pin')
                    .eq('school_id', schoolId)
                    .neq('parent_phone', null);

                recipientsData = data?.map((d: any) => ({
                    phone: cleanPhone(d.parent_phone),
                    vars: {
                        '{Parent Name}': d.parent_name || 'Parent',
                        '{Student Name}': d.name || 'Student',
                        '{Student ID}': d.admission_no || d.id?.substring(0, 8).toUpperCase(),
                        '{PIN}': d.pin || 'N/A',
                        '{Total Score}': 'CHECK PORTAL',
                        '{Link}': PORTAL_LINK
                    }
                })) || [];
            } else if (recipient === 'Specific Class') {
                const { data } = await supabase
                    .from('students')
                    .select('parent_phone, parent_name, name, admission_no, id, pin')
                    .eq('school_id', schoolId)
                    .eq('class', selectedClass)
                    .neq('parent_phone', null);

                recipientsData = data?.map((d: any) => ({
                    phone: cleanPhone(d.parent_phone),
                    vars: {
                        '{Parent Name}': d.parent_name || 'Parent',
                        '{Student Name}': d.name || 'Student',
                        '{Student ID}': d.admission_no || d.id?.substring(0, 8).toUpperCase(),
                        '{PIN}': d.pin || 'N/A',
                        '{Link}': PORTAL_LINK
                    }
                })) || [];
            } else if (recipient === 'Single Student') {
                if (selectedStudent?.id) {
                    const { data } = await supabase.from('students').select('*').eq('id', selectedStudent.id).single();
                    if (data && data.parent_phone) {
                        recipientsData = [{
                            phone: cleanPhone(data.parent_phone),
                            vars: {
                                '{Parent Name}': data.parent_name || 'Parent',
                                '{Student Name}': data.name,
                                '{Student ID}': data.admission_no || data.id?.substring(0, 8).toUpperCase(),
                                '{PIN}': data.pin || 'N/A',
                                '{Balance}': data.balance,
                                '{Link}': PORTAL_LINK
                            }
                        }];
                    } else {
                        throw new Error("Selected student has no parent data.");
                    }
                }
            } else if (recipient === 'Teachers') {
                const { data } = await supabase
                    .from('profiles')
                    .select('phone_number, full_name')
                    .eq('school_id', schoolId)
                    .eq('role', 'teacher')
                    .not('phone_number', 'is', null);

                recipientsData = data?.map((d: any) => ({
                    phone: cleanPhone(d.phone_number),
                    vars: {
                        '{Parent Name}': d.full_name,
                        '{Student Name}': 'N/A',
                        '{Student ID}': 'N/A',
                        '{PIN}': 'N/A',
                        '{Link}': PORTAL_LINK
                    }
                })) || [];
            }

            // Exclude placeholders & invalid phones
            recipientsData = recipientsData.filter(r => isRealParentPhone(r.phone));

            if (recipientsData.length === 0) throw new Error("No recipients with valid phone numbers found.");

            const unitsPerMsg = Math.ceil((message.length || 1) / 160) || 1;
            const actualCost = recipientsData.length * unitsPerMsg;
            if (balance < actualCost) {
                throw new Error(`Insufficient balance. You need ${actualCost} SMS credits (${recipientsData.length} parents × ${unitsPerMsg} unit(s)) but have ${balance}.`);
            }

            // Send SMS via Hubtel Gateway
            const result = await sendHubtelSms({
                recipients: recipientsData,
                message,
                schoolName
            });

            // Deduct credits RPC
            await supabase.rpc('deduct_sms_credits', { p_school_id: schoolId, p_count: result.count * unitsPerMsg });

            // Log message
            await supabase.from('message_logs').insert({
                school_id: schoolId,
                date: new Date().toISOString().split('T')[0],
                type: recipient === 'Single Student' ? 'Individual SMS' : 'SMS Blast',
                recipient: recipient === 'Single Student' ? (selectedStudent?.name || 'Student') : recipient,
                content: message,
                status: 'Delivered'
            });

            return result;
        },
        onSuccess: (result: any) => {
            const count = typeof result === 'object' && result?.count !== undefined ? result.count : result;
            const skippedText = result?.skipped ? ` (${result.skipped} without phone numbers skipped)` : '';
            alert(`Success! Messages sent to ${count} recipient(s)${skippedText}.`);
            setMessage('');
            queryClient.invalidateQueries({ queryKey: ['smsBalance', schoolId] });
            queryClient.invalidateQueries({ queryKey: ['messageHistory', schoolId] });
            if (recipient === 'Single Student') {
                setSelectedStudent(null);
                setTargetStudentSearch('');
            }
        },
        onError: (error: any) => {
            alert("Error sending SMS: " + (error.message || "Unknown error"));
        }
    });


    // --- Handlers ---

    const getVariables = () => {
        const baseVars = ['{Parent Name}', '{Student Name}', '{Student ID}', '{PIN}', '{Link}'];
        if (recipient === 'Debtors') return [...baseVars, '{Balance}', '{Due Date}'];
        if (recipient === 'Results') return [...baseVars, '{Total Score}', '{Position}'];
        return baseVars;
    };

    const insertVariable = (variable: string) => {
        if (textAreaRef.current) {
            const start = textAreaRef.current.selectionStart;
            const end = textAreaRef.current.selectionEnd;
            const text = message;
            const newText = text.substring(0, start) + variable + text.substring(end);
            setMessage(newText);
            // Re-focus logic is tricky in strict mode with state updates on ref, but timeouts work usually
            setTimeout(() => {
                if (textAreaRef.current) {
                    textAreaRef.current.focus();
                    textAreaRef.current.setSelectionRange(start + variable.length, start + variable.length);
                }
            }, 0);
        } else {
            setMessage(prev => prev + variable);
        }
    };

    // Rendered Sample Preview for Parents
    const sampleMessagePreview = React.useMemo(() => {
        if (!message) return '';
        const sampleParent = selectedStudent?.parent_name || 'Mrs. Rebecca Adwubi';
        const sampleStudent = selectedStudent?.name || 'Baidoo Richard';
        const sampleId = selectedStudent?.admission_no || '2026CR014114';
        const samplePin = selectedStudent?.pin || '3815';
        const sampleBalance = selectedStudent?.balance ? `${currency.code} ${selectedStudent.balance}` : `${currency.code} 450`;
        const PORTAL_LINK = 'https://parent.base16schools.com/login';

        let preview = message;
        preview = preview.split('{Parent Name}').join(sampleParent);
        preview = preview.split('{Student Name}').join(sampleStudent);
        preview = preview.split('{Student ID}').join(sampleId);
        preview = preview.split('{PIN}').join(samplePin);
        preview = preview.split('{Balance}').join(sampleBalance);
        preview = preview.split('{Due Date}').join('15th Dec');
        preview = preview.split('{Total Score}').join('542/600 (88%)');
        preview = preview.split('{Position}').join('3rd');
        preview = preview.split('{Link}').join(PORTAL_LINK);
        return preview;
    }, [message, selectedStudent, currency.code]);

    const applyTemplate = (type: string) => {
        if (type === 'fee') setMessage(`Dear {Parent Name}, please pay outstanding fees of ${currency.code} {Balance} for {Student Name}. Thank you.`);
        if (type === 'result') setMessage("Dear {Parent Name}, {Student Name}'s term report is ready. Total Score: {Total Score}. View at {Link} PIN: {PIN}");
        if (type === 'portal') setMessage("Dear {Parent Name}, view {Student Name}'s report online at {Link} Student ID: {Student ID} PIN: {PIN}");
        if (type === 'emergency') setMessage("URGENT NOTICE: School is closed tomorrow. Please keep children safe at home.");
    };

    return (
        <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
            {/* Balance Indicator */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-gradient-to-r from-slate-900 to-slate-800 text-white p-6 rounded-xl shadow-lg relative overflow-hidden">
                    <div className="relative z-10">
                        <p className="text-slate-400 text-xs font-bold uppercase tracking-wider">SMS Balance</p>
                        <h3 className="text-3xl font-black mt-1">{balance.toLocaleString()}</h3>
                        <p className="text-slate-400 text-xs">credits remaining</p>
                    </div>
                    <div className="absolute right-0 top-0 p-4 opacity-10"><MessageSquare className="w-24 h-24" /></div>
                </div>
                <div className="bg-white border border-slate-200 p-6 rounded-xl flex flex-col justify-center items-start shadow-sm hover:border-primary-300 transition-colors">
                    <p className="font-bold text-slate-800 mb-1">Running low?</p>
                    <p className="text-slate-500 text-xs mb-3">Top up your SMS credits to keep communicating.</p>
                    <div className="text-xs font-bold text-primary-600 bg-primary-50 px-3 py-2 rounded-lg cursor-pointer hover:bg-primary-100 transition-colors" onClick={() => window.location.hash = '#settings'}>
                        Go to Settings &gt; Billing &gt; SMS Credits
                    </div>
                </div>
            </div>
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <Users className="h-5 w-5 text-slate-500" /> Select Target Audience
                    </h3>
                    {recipient !== 'Test Phone' && (
                        <div className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-600 flex items-center gap-2">
                            {countingAudience ? (
                                <span className="animate-pulse">Checking audience...</span>
                            ) : (
                                <>
                                    <span className="flex items-center gap-1 text-green-700 font-bold">
                                        <UserCheck className="h-3.5 w-3.5" /> {audienceStats.valid} Valid Phone{audienceStats.valid !== 1 ? 's' : ''}
                                    </span>
                                    {audienceStats.missing > 0 && (
                                        <span className="flex items-center gap-1 text-amber-600">
                                            • <UserX className="h-3.5 w-3.5" /> {audienceStats.missing} No/Default Phone
                                        </span>
                                    )}
                                </>
                            )}
                        </div>
                    )}
                </div>

                <div className="space-y-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2 md:gap-3">
                        {[
                            { id: 'Debtors', label: 'Debtors' },
                            { id: 'All Parents', label: 'All Parents' },
                            { id: 'Results', label: 'Results' },
                            { id: 'Teachers', label: 'Teachers' },
                            { id: 'Specific Class', label: 'Specific Class' },
                            { id: 'Single Student', label: 'Single Student' },
                            { id: 'Test Phone', label: '🧪 Test SMS' }
                        ].map((r) => (
                            <button
                                key={r.id}
                                onClick={() => { setRecipient(r.id); setTargetStudentSearch(''); setSelectedStudent(null); }}
                                className={`p-3 rounded-xl border-2 text-left transition-all relative overflow-hidden ${recipient === r.id ? 'border-primary-600 bg-primary-50 ring-2 ring-primary-100' : 'border-slate-100 hover:border-slate-300'}`}
                            >
                                <span className="block font-bold text-slate-700 text-xs md:text-sm">{r.label}</span>
                            </button>
                        ))}
                    </div>

                    {/* Conditional Selectors */}
                    {recipient === 'Test Phone' && (
                        <div className="bg-amber-50/70 p-4 rounded-xl border border-amber-200 animate-in slide-in-from-top-2 space-y-2">
                            <div className="flex items-center gap-2 text-amber-800 font-bold text-sm">
                                <Smartphone className="h-4 w-4" /> Send Single Test SMS (Verify before blasting)
                            </div>
                            <p className="text-xs text-amber-700 leading-relaxed">
                                Enter your personal Ghana mobile phone number below. We will send 1 test message with sample student details so you can preview formatting and delivery.
                            </p>
                            <div className="flex flex-col sm:flex-row gap-2 pt-1 max-w-md">
                                <input
                                    type="tel"
                                    placeholder="e.g. 0502560760"
                                    value={testPhoneNumber}
                                    onChange={(e) => setTestPhoneNumber(e.target.value)}
                                    className="flex-1 px-3 py-2 border border-amber-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-amber-500 bg-white"
                                />
                                <button
                                    type="button"
                                    onClick={() => sendTestSMSMutation.mutate()}
                                    disabled={sendTestSMSMutation.isPending || !message.trim() || !testPhoneNumber.trim()}
                                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-bold shadow-sm transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                                >
                                    {sendTestSMSMutation.isPending ? 'Sending...' : 'Send Test Now'}
                                    {!sendTestSMSMutation.isPending && <Send className="h-3.5 w-3.5" />}
                                </button>
                            </div>
                            {!message.trim() && (
                                <p className="text-[11px] text-amber-600 font-medium pt-0.5">
                                    💡 Tip: Type a message or click one of the templates above first.
                                </p>
                            )}
                        </div>
                    )}

                    {recipient === 'Specific Class' && (
                        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 animate-in slide-in-from-top-2">
                            <label className="block text-sm font-bold text-slate-700 mb-2">Select Class</label>
                            <select
                                value={selectedClass}
                                onChange={(e) => setSelectedClass(e.target.value)}
                                className="w-full md:w-1/2 p-2 border rounded-lg bg-white"
                            >
                                {classes.map((c: string) => <option key={c} value={c}>{c}</option>)}
                            </select>
                        </div>
                    )}

                    {recipient === 'Single Student' && (
                        <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 animate-in slide-in-from-top-2">
                            <label className="block text-sm font-bold text-slate-700 mb-2">Search Student</label>
                            <div className="relative max-w-md">
                                <div className="relative">
                                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                                    <input
                                        type="text"
                                        className="w-full pl-9 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                                        placeholder="Type name to search..."
                                        value={targetStudentSearch}
                                        onChange={(e) => setTargetStudentSearch(e.target.value)}
                                    />
                                </div>

                                {selectedStudent && (
                                    <div className="mt-2 flex items-center gap-2 text-sm bg-green-50 text-green-700 px-3 py-2 rounded-lg border border-green-100">
                                        <CheckCircle className="h-4 w-4" />
                                        Selected: <b>{selectedStudent.name}</b> ({selectedStudent.class})
                                        <span className="text-xs text-slate-500 ml-1">Phone: {selectedStudent.parent_phone || 'None'}</span>
                                        <button onClick={() => setSelectedStudent(null)} className="ml-auto text-xs underline">Change</button>
                                    </div>
                                )}

                                {!selectedStudent && targetStudentSearch.length >= 2 && (
                                    <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-lg shadow-xl border border-slate-100 max-h-60 overflow-y-auto z-50">
                                        {searchingStudent ? (
                                            <div className="p-4 text-center text-xs text-slate-500">Searching...</div>
                                        ) : studentSearchResults.length > 0 ? (
                                            studentSearchResults.map((s: any) => (
                                                <button
                                                    key={s.id}
                                                    onClick={() => { setSelectedStudent(s); setTargetStudentSearch(''); }}
                                                    className="w-full text-left px-4 py-3 hover:bg-slate-50 border-b border-slate-50 last:border-0"
                                                >
                                                    <p className="font-bold text-sm text-slate-800">{s.name}</p>
                                                    <p className="text-xs text-slate-500">{s.class} • {s.parent_phone || 'No Phone'}</p>
                                                </button>
                                            ))
                                        ) : (
                                            <div className="p-4 text-center text-xs text-slate-500">No students found.</div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                </div>
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <MessageSquare className="h-5 w-5 text-slate-500" /> Compose Message
                    </h3>
                    <div className="flex flex-wrap gap-2">
                        <button onClick={() => applyTemplate('fee')} className="px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded-full text-xs font-medium text-slate-600 transition-colors">Fee Template</button>
                        <button onClick={() => applyTemplate('result')} className="px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded-full text-xs font-medium text-slate-600 transition-colors">Results Template</button>
                        <button onClick={() => applyTemplate('portal')} className="px-3 py-1 bg-blue-50 hover:bg-blue-100 rounded-full text-xs font-medium text-blue-600 transition-colors border border-blue-100">Portal Credentials</button>
                        <button onClick={() => applyTemplate('emergency')} className="px-3 py-1 bg-red-50 hover:bg-red-100 rounded-full text-xs font-medium text-red-600 transition-colors border border-red-100">Emergency</button>
                    </div>
                </div>

                <div className="space-y-3">
                    {/* Toolbar Row 1: Actions & Tools */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2">
                            {/* Live Preview Toggle */}
                            <button
                                type="button"
                                onClick={() => setShowPreview(!showPreview)}
                                disabled={!message}
                                className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-all flex items-center gap-1.5 shadow-sm ${
                                    showPreview
                                        ? 'bg-primary-600 text-white border-primary-600'
                                        : 'bg-white text-slate-700 border-slate-200 hover:border-primary-400 hover:text-primary-600'
                                } disabled:opacity-40 disabled:cursor-not-allowed`}
                            >
                                <Smartphone className="h-3.5 w-3.5" />
                                <span>{showPreview ? 'Hide Preview' : 'Preview SMS'}</span>
                            </button>

                            {/* 1-SMS Cap Toggle */}
                            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer select-none px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-slate-300 shadow-sm">
                                <input
                                    type="checkbox"
                                    checked={limitToOneSms}
                                    onChange={(e) => setLimitToOneSms(e.target.checked)}
                                    className="rounded text-primary-600 focus:ring-primary-500 h-3.5 w-3.5"
                                />
                                <span>Cap at 1 SMS (Max 160)</span>
                            </label>
                        </div>

                        {/* Character count / segment badge */}
                        <div className="text-xs font-medium text-slate-500 flex items-center gap-2">
                            <span className={limitToOneSms && message.length >= 150 ? 'text-red-600 font-bold' : message.length > 135 ? 'text-amber-600 font-bold' : 'text-slate-600'}>
                                {message.length}{limitToOneSms ? '/160' : ''} chars
                            </span>
                            <span className="text-slate-300">•</span>
                            <span className={Math.ceil((message.length || 1) / 160) > 1 ? 'text-amber-700 font-bold' : 'text-slate-500'}>
                                {Math.ceil((message.length || 1) / 160) || 1} SMS unit{Math.ceil((message.length || 1) / 160) !== 1 ? 's' : ''}
                            </span>
                        </div>
                    </div>

                    {/* Toolbar Row 2: Dynamic Variables */}
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-primary-700 bg-primary-50 px-2 py-1 rounded-md flex items-center gap-1 mr-1">
                            <Sparkles className="h-3 w-3" /> Insert:
                        </span>
                        {getVariables().map(v => (
                            <button
                                key={v}
                                onClick={() => insertVariable(v)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 text-xs font-mono hover:bg-white hover:border-primary-400 hover:text-primary-600 transition-colors shadow-2xs"
                            >
                                {v}
                            </button>
                        ))}
                    </div>

                    {/* Message Area */}
                    <div className="relative">
                        <textarea
                            ref={textAreaRef}
                            value={message}
                            maxLength={limitToOneSms ? 160 : 480}
                            onChange={e => setMessage(e.target.value)}
                            className="w-full h-36 p-4 border border-slate-300 rounded-xl focus:ring-2 focus:ring-primary-600 outline-none resize-none font-sans text-base leading-relaxed"
                            placeholder={`Type your message here. Click variables above to insert dynamic data.\ne.g. Dear {Parent Name}...`}
                        ></textarea>
                    </div>

                    {/* Live Parent Phone Bubble Preview */}
                    {showPreview && message && (
                        <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 animate-in slide-in-from-top-2 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-700 flex items-center gap-1.5">
                                    <Smartphone className="h-3.5 w-3.5 text-primary-600" />
                                    How it appears on a Parent's Phone:
                                </span>
                                <span className="text-slate-500 font-mono text-[11px]">
                                    {sampleMessagePreview.length} chars • {Math.ceil(sampleMessagePreview.length / 160) || 1} SMS unit(s)
                                </span>
                            </div>

                            {/* SMS Chat Bubble */}
                            <div className="bg-white p-3.5 rounded-2xl rounded-tl-sm border border-slate-200/90 shadow-sm max-w-lg space-y-1">
                                <div className="text-[10px] font-bold text-primary-700 uppercase tracking-wider flex items-center justify-between border-b border-slate-100 pb-1">
                                    <span>From: {schoolName || 'Amanpene'}</span>
                                    <span className="text-slate-400 font-normal">Now</span>
                                </div>
                                <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap pt-1 font-sans">
                                    {sampleMessagePreview}
                                </p>
                            </div>
                            <p className="text-[11px] text-slate-500 italic">
                                * Tags like {"{Student Name}"} and {"{Parent Name}"} are automatically replaced with each parent's real details.
                            </p>
                        </div>
                    )}
                </div>

                <div className="flex flex-col sm:flex-row justify-between items-center gap-4 pt-2 border-t border-slate-100">
                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3 w-full sm:w-auto">
                        {recipient !== 'Test Phone' && (
                            <>
                                <span>
                                    Recipients: <b className="text-slate-800">{audienceStats.valid}</b>
                                </span>
                                <span>•</span>
                                <span>
                                    Est. Cost:{' '}
                                    <b className="text-primary-700">
                                        {audienceStats.valid * (Math.ceil((message.length || 1) / 160) || 1)} SMS Credits
                                    </b>
                                </span>
                            </>
                        )}
                        {recipient === 'Test Phone' && (
                            <span className="text-amber-700 font-medium">
                                Test mode active: 1 message will be sent to {testPhoneNumber || '(enter phone above)'}
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                        <button
                            onClick={() => sendSMSMutation.mutate()}
                            disabled={sendSMSMutation.isPending || sendTestSMSMutation.isPending || !message || (recipient !== 'Test Phone' && audienceStats.valid === 0)}
                            className="w-full sm:w-auto px-8 bg-primary-600 text-white py-3 rounded-xl font-bold hover:bg-primary-700 transition-colors shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {sendSMSMutation.isPending
                                ? 'Personalizing & Sending...'
                                : recipient === 'Test Phone'
                                ? 'Send Test SMS'
                                : `Send Blast to ${audienceStats.valid} Parent${audienceStats.valid !== 1 ? 's' : ''}`}
                            {!sendSMSMutation.isPending && <Send className="h-4 w-4" />}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

const NoticeCard: React.FC<{ notice: Notice, onDelete: (id: string) => void, isTeacher: boolean, currentUserId: string }> = ({ notice, onDelete, isTeacher, currentUserId }) => {
    const isUrgent = notice.priority === 'Urgent';
    const canDelete = !isTeacher || notice.author_id === currentUserId;

    return (
        <div className={`relative p-6 rounded-xl shadow-sm border transition-all hover:shadow-md hover:-translate-y-1 ${isUrgent ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'}`}>
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-slate-300 shadow-sm border-2 border-white z-10"></div>
            <div className="flex justify-between items-start mb-3">
                <div className="flex gap-2">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${isUrgent ? 'bg-red-200 text-red-800' : 'bg-amber-200 text-amber-800'}`}>
                        {notice.priority}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded uppercase bg-white/60 text-slate-600 border border-slate-200">
                        {notice.audience === 'Specific Teacher' ? 'Private' : notice.audience}
                    </span>
                </div>
                {canDelete && (
                    <button onClick={() => onDelete(notice.id)} className="text-slate-400 hover:text-red-500 transition-colors">
                        <Trash2 className="h-4 w-4" />
                    </button>
                )}
            </div>
            <h3 className="font-bold text-slate-900 text-lg mb-2 leading-tight">{notice.title}</h3>
            <p className="text-slate-700 text-sm leading-relaxed mb-4 min-h-[60px] whitespace-pre-wrap">{notice.message}</p>
            <div className="pt-4 border-t border-slate-200/50 flex justify-between items-center text-[10px] font-medium text-slate-500">
                <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {notice.date}</span>
                <span className="bg-white/50 px-2 py-1 rounded truncate max-w-[120px]">By: {notice.author?.full_name || 'System'}</span>
            </div>
        </div>
    );
};

const PostNoticeModal = ({ onClose, onPost, isTeacher, schoolId }: any) => {
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [priority, setPriority] = useState<'Normal' | 'Urgent'>('Normal');
    // Teachers can ONLY post to Admins. Admins can choose audience.
    const [audience, setAudience] = useState<any>(isTeacher ? 'Admins Only' : 'All Staff');
    const [targetTeacherId, setTargetTeacherId] = useState('');

    const { data: teachers = [] } = useQuery({
        queryKey: ['teachersList', schoolId],
        queryFn: () => fetchTeachers(schoolId),
        enabled: !isTeacher && audience === 'Specific Teacher'
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onPost({
            title,
            message,
            priority,
            audience,
            target_user_id: audience === 'Specific Teacher' ? targetTeacherId : null,
            date: new Date().toISOString().split('T')[0]
        });
    };

    return (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200 border border-slate-200">
                <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                    <h3 className="font-bold text-lg text-slate-800">
                        {isTeacher ? 'Message to School Admin' : 'Post New Notice'}
                    </h3>
                    <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-full transition-colors text-slate-400 group">
                        <X className="h-5 w-5 group-hover:rotate-90 transition-transform" />
                    </button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Subject / Title</label>
                        <input required type="text" className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white transition-all" value={title} onChange={e => setTitle(e.target.value)} placeholder={isTeacher ? "e.g. Leave request for Monday" : "e.g. Staff Meeting"} />
                    </div>
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Detailed Message</label>
                        <textarea required className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary-500 focus:bg-white h-32 resize-none transition-all" value={message} onChange={e => setMessage(e.target.value)} placeholder="Type your announcement here..." />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Priority Level</label>
                            <select className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary-500 transition-all font-medium" value={priority} onChange={e => setPriority(e.target.value as any)}>
                                <option value="Normal">Normal</option>
                                <option value="Urgent">Urgent</option>
                            </select>
                        </div>
                        {!isTeacher && (
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Target Audience</label>
                                <select className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-primary-500 transition-all font-medium" value={audience} onChange={e => setAudience(e.target.value as any)}>
                                    <option value="All Staff">All Staff</option>
                                    <option value="Teaching Staff">Teachers Only</option>
                                    <option value="All Students">Students/Parents</option>
                                    <option value="Admins Only">Admins Only</option>
                                    <option value="Specific Teacher">One Teacher</option>
                                </select>
                            </div>
                        )}
                        {isTeacher && (
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Sent To</label>
                                <div className="p-2.5 bg-blue-50 text-blue-700 rounded-lg text-sm font-bold border border-blue-100 flex items-center gap-2">
                                    <AlertCircle className="h-4 w-4" /> School Admin
                                </div>
                            </div>
                        )}
                    </div>

                    {!isTeacher && audience === 'Specific Teacher' && (
                        <div className="animate-in slide-in-from-top-2">
                            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">Choose Teacher</label>
                            <select
                                required
                                className="w-full p-2.5 bg-blue-50 border border-blue-200 rounded-lg outline-none focus:ring-2 focus:ring-primary-500 transition-all"
                                value={targetTeacherId}
                                onChange={e => setTargetTeacherId(e.target.value)}
                            >
                                <option value="">Select a teacher...</option>
                                {teachers.map((t: any) => (
                                    <option key={t.id} value={t.id}>{t.full_name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="pt-4 flex flex-col gap-3">
                        <button type="submit" className="w-full px-4 py-3 bg-primary-600 text-white rounded-xl hover:bg-primary-700 text-sm font-bold shadow-lg shadow-primary-200 transition-all active:scale-95 flex items-center justify-center gap-2">
                            {isTeacher ? <Send className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                            {isTeacher ? 'Send Message to Admin' : 'Post Announcement'}
                        </button>
                        <button type="button" onClick={onClose} className="w-full px-4 py-2 text-slate-500 hover:text-slate-800 text-xs font-bold transition-colors">Dismiss</button>
                    </div>
                </form>
            </div>
        </div>
    );
};

const NoticeBoard = ({ isTeacher, currentUser }: { isTeacher: boolean, currentUser: any }) => {
    const schoolId = currentUser?.school_id;
    const queryClient = useQueryClient();
    const [isModalOpen, setIsModalOpen] = useState(false);

    const { data: notices = [], isLoading } = useQuery({
        queryKey: ['notices', schoolId, currentUser?.id],
        queryFn: () => fetchNotices(schoolId, currentUser),
        enabled: !!schoolId
    });

    const postNoticeMutation = useMutation({
        mutationFn: async (noticeData: any) => {
            const category = noticeData.priority === 'Urgent' ? 'Urgent' : 'General';
            const audience = noticeData.audience === 'Teaching Staff' ? 'Teachers Only'
                : noticeData.audience === 'All Students' ? 'Parents Only'
                : 'All';

            const { error } = await supabase.from('app_notifications').insert({
                school_id: schoolId,
                sender_id: currentUser.id,
                title: noticeData.title,
                message: noticeData.message,
                category: category,
                target_audience: audience,
                target_class: noticeData.target_class || null
            });
            if (error) throw error;
        },
        onSuccess: () => {
            setIsModalOpen(false);
            queryClient.invalidateQueries({ queryKey: ['notices', schoolId] });
            queryClient.invalidateQueries({ queryKey: ['recentNotices', schoolId] });
            alert(isTeacher ? 'Message sent to school administration.' : 'Notice posted successfully.');
        },
        onError: (err: any) => alert('Failed to post: ' + err.message)
    });

    const deleteNoticeMutation = useMutation({
        mutationFn: async (id: string) => {
            const { error } = await supabase.from('app_notifications').delete().eq('id', id);
            if (error) throw error;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['notices', schoolId] });
            queryClient.invalidateQueries({ queryKey: ['recentNotices', schoolId] });
        }
    });

    const handleDelete = (id: string) => {
        if (!confirm('Are you sure you want to delete this notice/message?')) return;
        deleteNoticeMutation.mutate(id);
    };

    return (
        <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                    <StickyNote className="h-5 w-5 text-primary-500" />
                    {isTeacher ? 'My Notice Board' : 'School Notices & Messages'}
                </h2>
                <button onClick={() => setIsModalOpen(true)} className="w-full sm:w-auto bg-primary-600 text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-primary-700 flex items-center justify-center gap-2 shadow-lg shadow-primary-100 transition-all hover:-translate-y-0.5 active:translate-y-0">
                    {isTeacher ? <MessageSquare className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    {isTeacher ? 'Message Admin' : 'Post New Notice'}
                </button>
            </div>

            {isLoading ? <Loading type="skeleton" fullScreen={false} /> : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {notices.length > 0 ? notices.map((n: any) => (
                        <NoticeCard
                            key={n.id}
                            notice={n}
                            onDelete={handleDelete}
                            isTeacher={isTeacher}
                            currentUserId={currentUser?.id}
                        />
                    )) : (
                        <div className="col-span-2 text-center py-20 bg-white rounded-2xl border-2 border-dashed border-slate-200">
                            <div className="bg-slate-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                                <StickyNote className="h-8 w-8 text-slate-300" />
                            </div>
                            <p className="text-slate-400 font-medium">No announcements or messages yet.</p>
                        </div>
                    )}
                </div>
            )}
            {isModalOpen && (
                <PostNoticeModal
                    onClose={() => setIsModalOpen(false)}
                    onPost={postNoticeMutation.mutate}
                    isTeacher={isTeacher}
                    schoolId={schoolId}
                />
            )}
        </div>
    );
};

const HistoryTable = ({ currentUser }: { currentUser: any }) => {
    const schoolId = currentUser?.school_id;

    const { data: history = [], isLoading } = useQuery({
        queryKey: ['messageHistory', schoolId],
        queryFn: () => fetchMessageHistory(schoolId),
        enabled: !!schoolId
    });

    if (isLoading) return <Loading type="skeleton" fullScreen={false} />;

    return (
        <div className="space-y-4">
            {/* Mobile History Cards */}
            <div className="md:hidden space-y-4">
                {history.length > 0 ? history.map((log: any) => (
                    <div key={log.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
                        <div className="flex justify-between items-start">
                            <div>
                                <span className="text-xs font-bold text-slate-400 block mb-1">{log.date}</span>
                                <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                                    {log.type}
                                    <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[10px] text-slate-500 border border-slate-200 font-normal">{log.recipient}</span>
                                </h4>
                            </div>
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${log.status === 'Delivered' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                {log.status === 'Delivered' ? <CheckCircle className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                                {log.status}
                            </span>
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-2 bg-slate-50 p-2.5 rounded-lg italic border border-slate-100">"{log.content}"</p>
                    </div>
                )) : (
                    <div className="p-8 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">No message history found.</div>
                )}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden animate-in fade-in slide-in-from-right-4 duration-300">
                <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 border-b border-slate-100">
                        <tr>
                            <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Date</th>
                            <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Type</th>
                            <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase">Recipient</th>
                            <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase w-1/3">Content Preview</th>
                            <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase text-right">Status</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {history.length > 0 ? history.map((log: any) => (
                            <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                                <td className="px-6 py-4 text-sm text-slate-600">{log.date}</td>
                                <td className="px-6 py-4 text-sm font-medium text-slate-800">{log.type}</td>
                                <td className="px-6 py-4 text-sm text-slate-600"><span className="bg-slate-100 px-2 py-1 rounded text-xs border border-slate-200">{log.recipient}</span></td>
                                <td className="px-6 py-4 text-sm text-slate-500 truncate max-w-xs">{log.content}</td>
                                <td className="px-6 py-4 text-right">
                                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${log.status === 'Delivered' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                        {log.status === 'Delivered' ? <CheckCircle className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                                        {log.status}
                                    </span>
                                </td>
                            </tr>
                        )) : <tr><td colSpan={5} className="p-8 text-center text-slate-400">No message history found.</td></tr>}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default Communication;