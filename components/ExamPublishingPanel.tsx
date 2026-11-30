import React from 'react';
import {
    CheckCircle,
    Clock,
    FileText,
    Send,
    Loader2,
    X,
    Printer,
    User,
    ChevronDown,
    Trash2,
    ShieldAlert,
    ClipboardCheck,
    Search
} from 'lucide-react';
import { useExamsContext } from './ExamsContext';
import ReportCard, { toOrdinal } from './ReportCard';
import { Student } from './ExamsTypes';

export const ExamPublishingPanel: React.FC = () => {
    const [searchQuery, setSearchQuery] = React.useState('');
    const [sortBy, setSortBy] = React.useState<'posAsc' | 'posDesc' | 'scoreDesc' | 'scoreAsc' | 'nameAsc'>('posAsc');

    const {
        activeTab,
        availableClasses,
        releasedClasses,
        subjectAssignments,
        submissionOverview,
        students,
        viewingClassList,
        setViewingClassList,
        setSelectedClass,
        setReleaseModalData,
        releaseModalData,
        publishResultsMutation,
        isBulkPrinting,
        triggerBulkPrint,
        setReportStudent,
        reportStudent,
        getPrefilledResults,
        reportResultsRaw,
        schoolInfo,
        localConfig,
        schoolId,
        activeModules,
        studentRank,
        classRanks,
        classResultsRaw,
        handleConfirmRelease,
        allReportCards,
        allAssignments,
        expandedMonitoringClass,
        setExpandedMonitoringClass,
        selectedSubject,
        setSelectedSubject,
        handleResetSubjectMarks,
        classStudents,
        getExistingScore,
        getLayoutForClass
    } = useExamsContext();

    const processedStudents = React.useMemo(() => {
        if (!viewingClassList) return [];
        let list = (students as Student[]).filter(s => s.class?.trim().toLowerCase() === viewingClassList?.trim().toLowerCase());
        
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase().trim();
            list = list.filter(s => s.name.toLowerCase().includes(query));
        }

        list.sort((a, b) => {
            const aResults = getPrefilledResults(a, classResultsRaw);
            const aTotal = aResults.reduce((sum, r) => sum + (r.total || 0), 0);
            const bResults = getPrefilledResults(b, classResultsRaw);
            const bTotal = bResults.reduce((sum, r) => sum + (r.total || 0), 0);

            const aRank = classRanks[a.id]?.position ?? 99999;
            const bRank = classRanks[b.id]?.position ?? 99999;

            if (sortBy === 'posAsc') {
                return aRank - bRank;
            }
            if (sortBy === 'posDesc') {
                return bRank - aRank;
            }
            if (sortBy === 'scoreDesc') {
                return bTotal - aTotal;
            }
            if (sortBy === 'scoreAsc') {
                return aTotal - bTotal;
            }
            if (sortBy === 'nameAsc') {
                return a.name.localeCompare(b.name);
            }
            return 0;
        });

        return list;
    }, [students, viewingClassList, searchQuery, sortBy, classResultsRaw, classRanks, getPrefilledResults]);

    if (activeTab !== 'publishing') return null;

    return (
        <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
            {/* Header bar */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <div>
                    <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Report Card Publishing</h3>
                    <p className="text-sm text-slate-500 font-medium tracking-wide">Manage report publication state and view final report cards.</p>
                </div>
                <div className="flex items-center gap-3 text-[10px] font-black uppercase tracking-widest">
                    <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block" />Released</span>
                    <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />Pending</span>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {availableClasses.map((cls: string) => {
                    const isReleased = releasedClasses.includes(cls.trim().toLowerCase());

                    // Compute submission progress for this class
                    const classConf = (subjectAssignments || []).filter((sa: any) => {
                        const cl = Array.isArray(sa.classes) ? sa.classes[0] : sa.classes;
                        return cl?.name?.trim().toLowerCase() === cls.trim().toLowerCase();
                    });

                    const classSubs = classConf.map((sa: any) => {
                        const subj = Array.isArray(sa.subjects) ? sa.subjects[0] : sa.subjects;
                        const subjName = subj?.name;
                        const teachers = (allAssignments || []).filter((a: any) =>
                            a.class_name?.trim().toLowerCase() === cls.trim().toLowerCase() &&
                            (
                                a.subject_name?.trim().toLowerCase() === subjName?.trim().toLowerCase() ||
                                a.subject_name === null
                            )
                        ).map((a: any) => a.teacher_name).filter(Boolean);

                        const teacherLabel = teachers.length > 0 ? [...new Set(teachers)].join(', ') : 'Unassigned';
                        const statusEntry = (submissionOverview || []).find((s: any) =>
                            s.class_name?.trim().toLowerCase() === cls.trim().toLowerCase() &&
                            s.subject_name?.trim().toLowerCase() === subjName?.trim().toLowerCase()
                        );

                        return {
                            subject_name: subjName,
                            status: statusEntry?.status || 'Pending',
                            teacherName: teacherLabel
                        };
                    });

                    const totalSubjects = classSubs.length;
                    const submittedSubjects = classSubs.filter((s: any) => s.status === 'Submitted').length;
                    const progressPct = totalSubjects > 0 ? Math.round((submittedSubjects / totalSubjects) * 100) : 0;
                    const allSubmitted = totalSubjects > 0 && submittedSubjects === totalSubjects;
                    const studentCount = (students as Student[]).filter(s => s.class?.trim().toLowerCase() === cls.trim().toLowerCase()).length;

                    return (
                        <div
                            key={cls}
                            className={`relative bg-white rounded-3xl border overflow-hidden shadow-sm hover:shadow-md hover:border-slate-350 transition-all duration-300 flex flex-col
                                ${isReleased ? 'border-2 border-primary-500' : 'border-slate-200/80'}`}
                        >
                            {/* Status ribbon */}
                            <div className="px-5 py-4 flex items-center justify-between border-b border-slate-100 bg-slate-50/50">
                                <div className="flex flex-col gap-0.5">
                                    <h4 className="font-black text-slate-800 uppercase tracking-tight text-[15px]">{cls}</h4>
                                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">{studentCount} Students</p>
                                </div>
                                <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full border flex items-center gap-1.5 
                                    ${isReleased 
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                                        : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${isReleased ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                                    {isReleased ? 'Released' : 'Pending'}
                                </span>
                            </div>

                            <div className="p-5 flex-1 flex flex-col gap-4">
                                {/* Stats row */}
                                <div className="grid grid-cols-3 gap-2">
                                    <div className="bg-slate-50/50 rounded-xl p-2.5 text-center border border-slate-100/80">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Students</p>
                                        <p className="text-base font-black text-slate-700">{studentCount}</p>
                                    </div>
                                    <div className="bg-slate-50/50 rounded-xl p-2.5 text-center border border-slate-100/80">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Subjects</p>
                                        <p className="text-base font-black text-slate-700">{totalSubjects}</p>
                                    </div>
                                    <div className="bg-slate-50/50 rounded-xl p-2.5 text-center border border-slate-100/80">
                                        <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Submitted</p>
                                        <p className={`text-base font-black ${allSubmitted ? 'text-emerald-600' : 'text-amber-600'}`}>{submittedSubjects}/{totalSubjects}</p>
                                    </div>
                                </div>

                                {/* Progress bar */}
                                <div>
                                    <div className="flex justify-between items-center mb-1.5">
                                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Entry Progress</span>
                                        <span className="text-[9px] font-black text-slate-950">{progressPct}%</span>
                                    </div>
                                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                        <div
                                            className="h-full rounded-full transition-all duration-700 bg-slate-900"
                                            style={{ width: `${progressPct}%` }}
                                        />
                                    </div>
                                    {!allSubmitted && totalSubjects > 0 && (
                                        <p className="text-[9px] text-amber-600 font-semibold mt-1.5 flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block" />
                                            {totalSubjects - submittedSubjects} subject{totalSubjects - submittedSubjects !== 1 ? 's' : ''} pending submission
                                        </p>
                                    )}
                                    {allSubmitted && !isReleased && (
                                        <p className="text-[9px] text-emerald-600 font-semibold mt-1.5 flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
                                            All subjects submitted — ready to release
                                        </p>
                                    )}
                                </div>

                                {/* Track Submissions Accordion */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        const isExpanded = expandedMonitoringClass === cls;
                                        setExpandedMonitoringClass(isExpanded ? null : cls);
                                        setSelectedClass(cls);
                                        setSelectedSubject('');
                                    }}
                                    className="w-full py-2.5 text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 rounded-xl transition-all flex items-center justify-center gap-1.5 border border-slate-200/60"
                                >
                                    <ClipboardCheck className="w-3.5 h-3.5 text-slate-500" />
                                    {expandedMonitoringClass === cls ? "Hide Submissions" : "Track Submissions"}
                                </button>

                                {expandedMonitoringClass === cls && (
                                    <div className="border border-slate-100 rounded-xl bg-slate-50/30 p-3 space-y-2 mt-1 animate-in slide-in-from-top-1 duration-200">
                                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Subject Status</p>
                                        <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
                                            {classSubs.map((sub: any, idx: number) => {
                                                const isSubSubmitted = sub.status === 'Submitted';
                                                const isSelected = selectedSubject === sub.subject_name;

                                                return (
                                                    <div key={idx} className="flex flex-col gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedSubject(isSelected ? '' : sub.subject_name)}
                                                            className={`w-full flex items-center justify-between p-2.5 rounded-lg border text-left transition-all ${isSelected ? 'bg-white border-slate-900 shadow-sm' : 'bg-white border-slate-200 hover:border-slate-350'}`}
                                                        >
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <div className={`h-2 w-2 rounded-full shrink-0 ${isSubSubmitted ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                                                                <div className="min-w-0">
                                                                    <span className="font-bold text-slate-800 text-[10px] block truncate uppercase tracking-tight">{sub.subject_name}</span>
                                                                    <p className="text-[8px] font-bold text-slate-400 truncate uppercase tracking-wider">{sub.teacherName}</p>
                                                                </div>
                                                            </div>
                                                            <div className={`text-[8.5px] font-black uppercase px-2 py-0.5 rounded border ${isSubSubmitted ? 'bg-emerald-50/50 text-emerald-700 border-emerald-100' : 'bg-amber-50/50 text-amber-700 border-amber-100'}`}>
                                                                {isSubSubmitted ? 'Submitted' : sub.status}
                                                            </div>
                                                        </button>

                                                        {/* Sub-results preview table */}
                                                        {isSelected && (
                                                            <div className="bg-white rounded-lg border border-slate-200 shadow-md overflow-hidden p-2 text-xs">
                                                                <div className="bg-slate-50 p-1.5 border-b border-slate-100 flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-slate-700">
                                                                    <span>Read-Only Sheet</span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleResetSubjectMarks(cls, sub.subject_name)}
                                                                        className="px-1.5 py-0.5 rounded bg-red-50 text-red-600 hover:bg-red-100 transition-colors flex items-center gap-1 font-black"
                                                                    >
                                                                        <Trash2 className="w-2.5 h-2.5" /> Reset
                                                                    </button>
                                                                </div>
                                                                <div className="max-h-[150px] overflow-y-auto mt-1">
                                                                    <table className="w-full text-left border-collapse">
                                                                        <thead>
                                                                            <tr className="border-b border-slate-100">
                                                                                <th className="py-1 text-[8px] font-black text-slate-400 uppercase">Student</th>
                                                                                <th className="py-1 text-[8px] font-black text-slate-400 uppercase text-center w-12">Exam</th>
                                                                                <th className="py-1 text-[8px] font-black text-slate-800 uppercase text-center w-12">Total</th>
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody className="divide-y divide-slate-100">
                                                                            {classStudents.map(student => {
                                                                                const savedClass = getExistingScore(student.id, 'classScore');
                                                                                const savedExam = getExistingScore(student.id, 'examScore');
                                                                                const total = savedClass + savedExam;
                                                                                return (
                                                                                    <tr key={student.id}>
                                                                                        <td className="py-1 text-[9px] uppercase font-medium text-slate-600 truncate max-w-[80px]">{student.name}</td>
                                                                                        <td className="py-1 text-center text-[9px] text-slate-400">{savedExam}</td>
                                                                                        <td className="py-1 text-center text-[9px] font-bold text-slate-900">{total}</td>
                                                                                    </tr>
                                                                                );
                                                                            })}
                                                                        </tbody>
                                                                    </table>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {/* Actions */}
                                <div className="flex gap-2 mt-auto">
                                    <button
                                        onClick={() => { setViewingClassList(cls); setSelectedClass(cls); }}
                                        className="flex-1 py-2.5 text-xs font-bold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors flex items-center justify-center gap-1.5 border border-slate-200/40"
                                    >
                                        <FileText className="w-3.5 h-3.5 text-slate-500" /> View Reports
                                    </button>
                                    <button
                                        onClick={() => {
                                            const classCount = (students as Student[]).filter(s => s.class?.trim().toLowerCase() === cls.trim().toLowerCase()).length;
                                            const phoneCount = (students as Student[]).filter(s => s.class?.trim().toLowerCase() === cls.trim().toLowerCase() && s.parent_phone && s.parent_phone.length >= 9).length;
                                            setReleaseModalData({ className: cls, studentCount: classCount, validPhones: phoneCount });
                                        }}
                                        disabled={isReleased || publishResultsMutation.isPending}
                                        className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 shadow-sm border
                                            ${isReleased
                                                ? 'bg-emerald-50 text-emerald-600 border-emerald-100 cursor-not-allowed shadow-none'
                                                : allSubmitted
                                                    ? 'bg-slate-900 text-white border-slate-900 shadow-slate-200 hover:bg-slate-800'
                                                    : 'bg-slate-700 text-white border-slate-700 shadow-slate-200 hover:bg-slate-800'
                                            }`}
                                    >
                                        {isReleased
                                            ? <><CheckCircle className="w-3.5 h-3.5 text-emerald-500" /> Released</>
                                            : publishResultsMutation.isPending
                                                ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Releasing...</>
                                                : <><Send className="w-3.5 h-3.5" /> Release</>
                                        }
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })}

                {availableClasses.length === 0 && (
                    <div className="col-span-full p-20 text-center bg-white rounded-3xl border-4 border-dashed border-slate-100">
                        <Send className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                        <h3 className="text-lg font-bold text-slate-400">No Classes Configured</h3>
                        <p className="text-sm text-slate-300 mt-1">Set up your target classes in the Configuration tab first.</p>
                    </div>
                )}
            </div>

            {releaseModalData && (
                <ReleaseConfigModal
                    data={releaseModalData}
                    onClose={() => setReleaseModalData(null)}
                    onConfirm={handleConfirmRelease}
                    isProcessing={publishResultsMutation.isPending}
                />
            )}

            {/* Conditional Modals */}
            {viewingClassList && (
                <div className="fixed inset-0 bg-black/50 z-40 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white w-full max-w-4xl max-h-[85vh] overflow-hidden rounded-xl shadow-2xl flex flex-col">
                        <div className="p-4 border-b border-slate-100 flex flex-col gap-4 bg-slate-50">
                            <div className="flex justify-between items-center">
                                <div>
                                    <h3 className="font-bold text-lg text-slate-800">Class Performance & Reports</h3>
                                    <p className="text-xs text-slate-500 font-medium">Viewing {viewingClassList} ({processedStudents.length} Students)</p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={triggerBulkPrint}
                                        disabled={isBulkPrinting}
                                        className="flex items-center gap-2 bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-bold transition-colors shadow-sm disabled:opacity-50"
                                    >
                                        {isBulkPrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                                        {isBulkPrinting ? "Generating..." : "Print All Reports"}
                                    </button>
                                    <button 
                                        onClick={() => { setViewingClassList(null); setSearchQuery(''); }} 
                                        className="p-2 hover:bg-slate-200 rounded-full text-slate-500"
                                    >
                                        <X className="w-6 h-6" />
                                    </button>
                                </div>
                            </div>

                            {/* Filters Bar */}
                            <div className="flex flex-col sm:flex-row gap-3 justify-between items-center">
                                <div className="relative w-full sm:w-72">
                                    <input 
                                        type="text" 
                                        placeholder="Search student..." 
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.target.value)}
                                        className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-xl outline-none text-xs font-semibold text-slate-800 focus:border-primary-500 focus:ring-4 focus:ring-primary-50 transition-all"
                                    />
                                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                                        <Search className="w-3.5 h-3.5" />
                                    </span>
                                </div>

                                <div className="flex gap-2 items-center w-full sm:w-auto justify-end">
                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Sort by position:</span>
                                    <select 
                                        value={sortBy} 
                                        onChange={e => setSortBy(e.target.value as any)}
                                        className="p-2 border border-slate-300 rounded-xl outline-none bg-white font-bold text-xs text-slate-700 cursor-pointer shadow-sm focus:ring-4 focus:ring-primary-50"
                                    >
                                        <option value="posAsc">Position: 1st to Last (Ascending)</option>
                                        <option value="posDesc">Position: Last to 1st (Descending)</option>
                                        <option value="scoreDesc">Total Score: High to Low</option>
                                        <option value="scoreAsc">Total Score: Low to High</option>
                                        <option value="nameAsc">Name: A-Z</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div className="p-6 overflow-y-auto bg-slate-50/50 flex-1">
                            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                                <table className="min-w-full divide-y divide-slate-150">
                                    <thead className="bg-slate-50/80">
                                        <tr>
                                            <th className="px-6 py-3 text-left text-[9px] font-black text-slate-400 uppercase tracking-widest">Position</th>
                                            <th className="px-6 py-3 text-left text-[9px] font-black text-slate-400 uppercase tracking-widest">Student Name</th>
                                            <th className="px-6 py-3 text-center text-[9px] font-black text-slate-400 uppercase tracking-widest">Total Score</th>
                                            <th className="px-6 py-3 text-center text-[9px] font-black text-slate-400 uppercase tracking-widest">Average</th>
                                            <th className="px-6 py-3 text-center text-[9px] font-black text-slate-400 uppercase tracking-widest">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-150 bg-white">
                                        {processedStudents.map(student => {
                                            const studentResults = getPrefilledResults(student, classResultsRaw);
                                            const totalScore = studentResults.reduce((sum, r) => sum + (r.total || 0), 0);
                                            const subjCount = studentResults.filter(r => (r.total || 0) > 0 || (r as any).competency_status).length;
                                            const averageScore = subjCount > 0 ? (totalScore / subjCount).toFixed(1) : '—';
                                            const rankObj = classRanks[student.id];

                                            return (
                                                <tr key={student.id} className="hover:bg-slate-50/50 transition-colors">
                                                    <td className="px-6 py-3.5 whitespace-nowrap">
                                                        {rankObj?.position === 1 ? (
                                                            <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border border-amber-100 shadow-sm">🥇 1st</span>
                                                        ) : rankObj?.position === 2 ? (
                                                            <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-800 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border border-slate-200 shadow-sm">🥈 2nd</span>
                                                        ) : rankObj?.position === 3 ? (
                                                            <span className="inline-flex items-center gap-1 bg-orange-50 text-orange-850 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border border-orange-100 shadow-sm">🥉 3rd</span>
                                                        ) : rankObj?.position ? (
                                                            <span className="text-xs font-black text-slate-550">{toOrdinal(rankObj.position)}</span>
                                                        ) : (
                                                            <span className="text-slate-350 text-xs font-bold">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-3.5 whitespace-nowrap">
                                                        <div className="flex items-center gap-3">
                                                            <div className="h-8 w-8 rounded-lg bg-slate-50 overflow-hidden shrink-0 border border-slate-200/50 shadow-inner flex items-center justify-center">
                                                                {student.photo ? (
                                                                    <img src={student.photo} className="h-full w-full object-cover" />
                                                                ) : (
                                                                    <User className="h-4 w-4 text-slate-400" />
                                                                )}
                                                            </div>
                                                            <div className="min-w-0">
                                                                <h4 className="font-bold text-slate-800 text-sm truncate uppercase tracking-tight">{student.name}</h4>
                                                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest block">ID: {student.id.substring(0, 6)}</span>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-3.5 whitespace-nowrap text-center text-sm font-black text-slate-800">
                                                        {totalScore}
                                                    </td>
                                                    <td className="px-6 py-3.5 whitespace-nowrap text-center">
                                                        {averageScore !== '—' ? (
                                                            <span className="text-xs font-black text-primary-700 bg-primary-50 px-2 py-0.5 rounded-md border border-primary-100">{averageScore}%</span>
                                                        ) : (
                                                            <span className="text-slate-350 text-xs">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-3.5 whitespace-nowrap text-center">
                                                        <button
                                                            onClick={() => setReportStudent(student)}
                                                            className="inline-flex items-center gap-1 bg-slate-900 hover:bg-primary-600 text-white font-black text-[10px] uppercase tracking-widest px-3 py-1.5 rounded-lg transition-all cursor-pointer shadow-sm border-none"
                                                        >
                                                            <FileText className="w-3.5 h-3.5" /> View Report
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {processedStudents.length === 0 && (
                                <div className="p-12 text-center text-slate-450 font-bold border border-dashed border-slate-200 bg-white rounded-2xl mt-4">
                                    <p>No matching student records found</p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
            {reportStudent && (
                <ReportCard
                    student={students.find(s => s.id === reportStudent.id)!}
                    results={getPrefilledResults(reportStudent, reportResultsRaw)}
                    layout={getLayoutForClass(reportStudent.class)}
                    schoolConfig={{
                        ...schoolInfo,
                        ...localConfig,
                        report_card_config: {
                            ...(schoolInfo?.report_card_config || {}),
                            ...(localConfig?.report_card_config || {})
                        },
                        term_total_days: localConfig?.term_total_days
                    }}
                    onClose={() => setReportStudent(null)}
                    position={studentRank || classRanks[reportStudent.id] || null}
                    schoolId={schoolId}
                    activeModules={activeModules}
                    printMode={false}
                    savedReportData={allReportCards.find((r: any) => r.student_id === reportStudent.id)}
                />
            )}
        </div>
    );
};

// Internal Helper Modal (Extracted to keep panel clean)
interface ReleaseConfigModalProps {
    data: { className: string; studentCount: number; validPhones: number };
    onClose: () => void;
    onConfirm: (className: string, smsOption: 'none' | 'portal' | 'full') => void;
    isProcessing: boolean;
}

const ReleaseConfigModal: React.FC<ReleaseConfigModalProps> = ({ data, onClose, onConfirm, isProcessing }) => {
    const [publishToApp, setPublishToApp] = React.useState(true);
    const [smsOption, setSmsOption] = React.useState<'none' | 'portal' | 'full'>('portal');

    const estCredits = smsOption === 'full' ? data.validPhones * 2 : smsOption === 'portal' ? data.validPhones * 1 : 0;
    const estCostGHS = (estCredits * 0.03).toFixed(2);

    return (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center p-4 backdrop-blur-[2px] animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 flex flex-col gap-4 animate-in zoom-in-95 duration-200">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-2xl bg-primary-50 flex items-center justify-center text-primary-600 font-bold">
                            <Send className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="font-black text-slate-800 text-base">Release Report Cards</h3>
                            <p className="text-xs text-slate-500 font-medium">{data.className} • {data.studentCount} Students ({data.validPhones} reachable via phone)</p>
                        </div>
                    </div>
                    <button onClick={onClose} disabled={isProcessing} className="text-slate-400 hover:text-slate-600 p-1">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Channel 1: Parent App & Web Portal */}
                <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80 space-y-2">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={publishToApp}
                            onChange={(e) => setPublishToApp(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                        />
                        <div className="text-xs flex-1">
                            <div className="flex items-center justify-between">
                                <span className="font-bold text-slate-800">Publish to Parent App & Portal</span>
                                <span className="text-[10px] font-black uppercase tracking-wider text-green-700 bg-green-100 px-2 py-0.5 rounded-full">Included Free</span>
                            </div>
                            <p className="text-slate-500 text-[11px] mt-0.5">Students and parents can log in anytime to view and print the full official report card.</p>
                        </div>
                    </label>
                </div>

                {/* Channel 2: SMS Options */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">Direct SMS Dispatch</span>
                        {smsOption !== 'none' && (
                            <span className="text-primary-700 font-bold text-[11px]">
                                {estCredits} Credits (~GHS {estCostGHS})
                            </span>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-2 text-xs">
                        {/* Option A: Full SMS */}
                        <label
                            onClick={() => setSmsOption('full')}
                            className={`p-3 rounded-2xl border-2 cursor-pointer transition-all flex items-start gap-3 ${
                                smsOption === 'full' ? 'border-primary-600 bg-primary-50/60' : 'border-slate-100 hover:border-slate-200 bg-white'
                            }`}
                        >
                            <input
                                type="radio"
                                name="smsOption"
                                checked={smsOption === 'full'}
                                onChange={() => setSmsOption('full')}
                                className="mt-1 h-3.5 w-3.5 text-primary-600"
                            />
                            <div className="flex-1 space-y-0.5">
                                <div className="flex justify-between items-center">
                                    <span className="font-black text-slate-800">Full Terminal Results SMS</span>
                                    <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-md">2 SMS / Parent</span>
                                </div>
                                <p className="text-[11px] text-slate-600 leading-snug">
                                    Sends dense subjects, total score, position, remark, and login credentials directly in 1 continuous message.
                                </p>
                            </div>
                        </label>

                        {/* Option B: Alert + Link */}
                        <label
                            onClick={() => setSmsOption('portal')}
                            className={`p-3 rounded-2xl border-2 cursor-pointer transition-all flex items-start gap-3 ${
                                smsOption === 'portal' ? 'border-primary-600 bg-primary-50/60' : 'border-slate-100 hover:border-slate-200 bg-white'
                            }`}
                        >
                            <input
                                type="radio"
                                name="smsOption"
                                checked={smsOption === 'portal'}
                                onChange={() => setSmsOption('portal')}
                                className="mt-1 h-3.5 w-3.5 text-primary-600"
                            />
                            <div className="flex-1 space-y-0.5">
                                <div className="flex justify-between items-center">
                                    <span className="font-black text-slate-800">Portal Alert & Login Link</span>
                                    <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-md">1 SMS / Parent</span>
                                </div>
                                <p className="text-[11px] text-slate-600 leading-snug">
                                    Sends a notification with Student ID, PIN, and link to view and download full report online.
                                </p>
                            </div>
                        </label>

                        {/* Option C: Do not send SMS */}
                        <label
                            onClick={() => setSmsOption('none')}
                            className={`p-3 rounded-2xl border-2 cursor-pointer transition-all flex items-start gap-3 ${
                                smsOption === 'none' ? 'border-primary-600 bg-primary-50/60' : 'border-slate-100 hover:border-slate-200 bg-white'
                            }`}
                        >
                            <input
                                type="radio"
                                name="smsOption"
                                checked={smsOption === 'none'}
                                onChange={() => setSmsOption('none')}
                                className="mt-1 h-3.5 w-3.5 text-primary-600"
                            />
                            <div className="flex-1 space-y-0.5">
                                <span className="font-black text-slate-800">Do Not Send SMS</span>
                                <p className="text-[11px] text-slate-500 leading-snug">
                                    Only publish digitally to the portal. Uses 0 SMS credits.
                                </p>
                            </div>
                        </label>
                    </div>
                </div>

                <div className="flex gap-2.5 pt-2">
                    <button
                        onClick={onClose}
                        disabled={isProcessing}
                        className="flex-1 py-3 text-xs font-black uppercase tracking-wider text-slate-600 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => onConfirm(data.className, smsOption)}
                        disabled={isProcessing}
                        className="flex-1 py-3 text-xs font-black uppercase tracking-wider text-white bg-primary-600 rounded-xl hover:bg-primary-700 transition-colors flex items-center justify-center gap-1.5 shadow-md shadow-primary-200"
                    >
                        {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                        {isProcessing ? 'Releasing...' : 'Confirm & Release'}
                    </button>
                </div>
            </div>
        </div>
    );
};
