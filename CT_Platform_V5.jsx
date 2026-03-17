import React, { useState, useCallback, useMemo, useRef, useEffect } from "react";
import {
  fetchParticipants,
  upsertParticipant,
  insertParticipant,
  fetchCohorts,
  insertCohort,
  updateCohort,
  fetchAttendance,
  upsertAttendance,
  insertAuditLog,
  fetchAuditLog,
} from "./src/supabaseApi";

// ─────────────────────────────────────────────
// DESIGN TOKENS
// ─────────────────────────────────────────────
const T = {
  navy:"#0c1a2e",navyMid:"#142040",navyAlt:"#1a3060",
  blue:"#1d4ed8",blueHover:"#1e40af",blueLight:"#dbeafe",blueFaint:"#eff6ff",
  teal:"#0e7490",
  green:"#166534",greenBg:"#dcfce7",greenBd:"#86efac",
  amber:"#92400e",amberBg:"#fef3c7",amberBd:"#fcd34d",
  red:"#991b1b",redBg:"#fee2e2",redBd:"#fca5a5",
  orange:"#9a3412",orangeBg:"#ffedd5",orangeBd:"#fdba74",
  purple:"#6b21a8",purpleBg:"#f3e8ff",purpleBd:"#d8b4fe",
  slate:"#334155",
  bg:"#f1f5f9",panel:"#ffffff",panelAlt:"#f8fafc",
  border:"#e2e8f0",borderMid:"#cbd5e1",
  text:"#0f172a",textMid:"#475569",textSoft:"#94a3b8",
  rowHover:"#f8fafc",rowRisk:"#fff7f7",rowEdit:"#f0f7ff",
};

// ─────────────────────────────────────────────
// CONSTANTS
// ─────────────────────────────────────────────
const PROGRAMS=[
  {id:1,name:"Digital Literacy (Northstar)",short:"Digital Lit",hours:40,tuition:600,helc_licensed:true,snap:false},
  {id:2,name:"CompTIA Security+",short:"Security+",hours:100,tuition:1800,helc_licensed:true,snap:false},
  {id:3,name:"FAA Part 107 Drone Pilot",short:"Drone Pilot",hours:40,tuition:950,helc_licensed:true,snap:false},
  {id:4,name:"Guest Service Gold",short:"Guest Svc",hours:40,tuition:450,helc_licensed:true,snap:false},
  {id:5,name:"ServSafe",short:"ServSafe",hours:45,tuition:350,helc_licensed:true,snap:false},
  {id:6,name:"Certiport AI Fundamentals",short:"AI Fundamentals",hours:40,tuition:750,helc_licensed:true,snap:false},
  {id:7,name:"SNAP E&T",short:"SNAP E&T",hours:240,tuition:0,helc_licensed:false,snap:true,cert:"SNAP E&T Certificate of Completion",funding_source:"ITA (DOES)",weekly_hours:20,duration_days:90,monitor:"Mr. White (DOES Monitor)",enrollment_goal:150,enrollment_deadline:"2026-06-01",tracks:["Workforce Development","Job Search"],eligibility:["Enrolled in SNAP (Supplemental Nutrition Assistance Program)","Active ITA (Individual Training Account) dollars confirmed via DOES / AJC","NOT currently enrolled in another training or education program","Able to commit to 20 hours per week","DC resident (address verified at intake)","Meets DOES SNAP E&T eligibility requirements per signed agreement"]},
];
const isHelcProgram=(program_id)=>PROGRAMS.find(p=>p.id===program_id)?.helc_licensed??true;
const isSnapProgram=(program_id)=>PROGRAMS.find(p=>p.id===program_id)?.snap??false;

const INIT_COHORTS=[
  {id:1,prog:1,name:"Digital Lit — Winter 2026",start:"2026-01-13",sessions:20},
  {id:2,prog:2,name:"Security+ — Spring 2026",start:"2026-03-09",sessions:44},
  {id:3,prog:3,name:"Drone Pilot — Spring 2026",start:"2026-03-23",sessions:5},
  {id:4,prog:4,name:"Guest Service — Winter 2026",start:"2026-01-20",sessions:20},
  {id:5,prog:5,name:"ServSafe — Winter 2026",start:"2026-01-27",sessions:22},
  {id:6,prog:6,name:"AI Fund — Spring 2026",start:"2026-03-16",sessions:20},
  {id:7,prog:7,name:"SNAP E&T — Workforce Development (Summer 2026)",start:"2026-06-01",end:"2026-08-29",sessions:12,capacity:75,delivery:"In-Person",facilitator:"Anthony Pryor",location:"Room 101",status:"Active",notes:"Track 1 — Workforce Development. 20hrs/week in-person. ITA required.",snap_track:"Workforce Development"},
  {id:8,prog:7,name:"SNAP E&T — Job Search (Summer 2026)",start:"2026-06-01",end:"2026-08-29",sessions:12,capacity:75,delivery:"Hybrid",facilitator:"Phyllis Powell",location:"Room 103 / Zoom",status:"Active",notes:"Track 2 — Job Search. 20hrs/week hybrid. ITA required. Career services focus.",snap_track:"Job Search"},
];
const STAFF=["Anthony Pryor","Kevin Pryor","Dr. Monique Barr","Margaret Alexander",
             "Ramsey Dimando","Phyllis Powell","Veda Woods","Traci Jones",
             "Facilitator Leach","Facilitator Taylor","Facilitator Sukie"];
const ATT_STATUS=["P","T","E","A"];
const ATT_LABEL={P:"Present",T:"Tardy",E:"Excused",A:"Absent"};
const CORRECTION_REASONS=[
  "Data entry error — wrong participant","Data entry error — wrong status",
  "Late excused absence documentation received","Hybrid attendance — virtual log verified",
  "Tardy — arrived within first 15 minutes","Medical documentation received after entry",
  "System error at time of original entry","Other — see notes",
];
const COHORT_DROP_REASONS=[
  "Schedule conflict — moving to another cohort","LOA — cohort will complete before return",
  "Program transfer — changing programs","Administrative reassignment",
  "Cohort cancelled or closed","Participant request","Capacity correction","Other — see notes",
];
const COHORT_ASSIGN_REASONS=[
  "Initial enrollment","Transfer from another cohort","Return from LOA",
  "Cohort merge / restructure","Administrative assignment","Make-up / catch-up cohort","Other — see notes",
];
const WITHDRAWAL_REASONS=[
  "Personal","Employment Conflict","Financial","Medical","Moved",
  "Academic Performance","Program Not a Fit","Failure to Return from LOA",
  "Administrative","Other",
];
const EDUCATION_LEVELS=[
  "Less than High School","GED","High School Diploma","Some College",
  "Associate Degree","Bachelor's Degree","Graduate Degree","Other",
];
const RACES=[
  "Black / African American","Hispanic / Latino","White / Caucasian","Asian",
  "Native American / Alaska Native","Native Hawaiian / Pacific Islander",
  "Two or more races","Prefer not to answer",
];
const HELC_GAPS=[
  {id:1,item:"Teach-Out / Closure Policy",owner:"Kevin Pryor",due:"Apr 30",pct:0,sev:"CRITICAL"},
  {id:2,item:"FERPA Policy Document",owner:"Veda Woods",due:"Apr 30",pct:15,sev:"CRITICAL"},
  {id:3,item:"Financial Solvency Documentation",owner:"Kevin Pryor",due:"Jun 30",pct:10,sev:"CRITICAL"},
  {id:4,item:"AI Fundamentals Cost Disclosure",owner:"Ramsey Dimando",due:"Apr 15",pct:0,sev:"CRITICAL"},
  {id:5,item:"Student Handbook Branding",owner:"Anthony Pryor",due:"Apr 15",pct:10,sev:"HIGH"},
  {id:6,item:"Recruiter Training Records",owner:"Margaret Alexander",due:"May 31",pct:0,sev:"HIGH"},
  {id:7,item:"Faculty Currency Documentation",owner:"Dr. Monique Barr",due:"Apr 30",pct:45,sev:"HIGH"},
  {id:8,item:"Employment Follow-Up Backfill",owner:"Anthony Pryor",due:"Jul 31",pct:40,sev:"HIGH"},
];

const SNAP_TRACKS=["Workforce Development","Job Search"];
const SNAP_OUTREACH_PHASES=[
  {phase:1,label:"Phase 1 — Launch",dates:"Mar 16 – Apr 3",target:35},
  {phase:2,label:"Phase 2 — High Volume",dates:"Apr 6 – Apr 24",target:80},
  {phase:3,label:"Phase 3 — Conversion Push",dates:"Apr 27 – May 8",target:125},
  {phase:4,label:"Phase 4 — Final Fill",dates:"May 11 – Jun 1",target:150},
];
const SNAP_ELIGIBILITY_CHECKLIST=[
  {key:"snap_enrolled",label:"SNAP Enrolled",required:true},
  {key:"ita_verified",label:"ITA Verified (DOES / AJC)",required:true},
  {key:"not_enrolled_other",label:"Not Enrolled in Another Program",required:true},
  {key:"dc_resident",label:"DC Resident Confirmed",required:true},
  {key:"commitment_20hrs",label:"20 hrs/week Commitment Confirmed",required:true},
  {key:"does_agreement",label:"DOES SNAP E&T Agreement Signed",required:true},
];
const SNAP_FUNDING="SNAP/ITA";

const helcParticipants=(participants)=>participants.filter(p=>isHelcProgram(p.program_id));
const snapParticipants=(participants)=>participants.filter(p=>isSnapProgram(p.program_id));
const itaVerifiedSnap=(participants)=>snapParticipants(participants).filter(p=>p.ita_verified);

// Document type definitions
const DOC_TYPES=[
  {key:"enrollment",label:"Enrollment Agreement",req:true,icon:"📋",
   accept:".pdf,.docx,.doc",
   note:"Required before Day 1 (HELC Sec 5)",
   helc:"HELC Sec 5 — must be signed before first class session"},
  {key:"id",label:"Government-Issued Photo ID",req:true,icon:"🪪",
   accept:".pdf,.jpg,.jpeg,.png",
   note:"Required before Day 1",
   helc:"Driver's license, passport, or state ID accepted"},
  {key:"ferpa",label:"FERPA Disclosure Acknowledgment",req:true,icon:"🔒",
   accept:".pdf,.docx,.doc",
   note:"Required before any records access (FERPA)",
   helc:"FERPA — required before sharing any records with third parties"},
  {key:"handbook",label:"Student Handbook Acknowledgment",req:true,icon:"📖",
   accept:".pdf,.docx,.doc",
   note:"Attendance policy acknowledgment required Day 1",
   helc:"HELC Sec 5 — student must acknowledge attendance & grading policy"},
  {key:"tabe",label:"TABE / CASAS Assessment",req:false,icon:"📊",
   accept:".pdf,.docx,.doc,.jpg,.jpeg,.png",
   note:"Required if no verified diploma or GED on file",
   helc:"Required for participants without verified secondary credential"},
];

const MAX_FILE_MB=10;

// ─────────────────────────────────────────────
// SEED DATA
// ─────────────────────────────────────────────
const mkDocFile=(name,size,by,at,ref)=>({name,size,uploaded_by:by,uploaded_at:at,storage_ref:ref,upload_id:`UPL-${Math.floor(Math.random()*9000)+1000}`});
const MA="Margaret Alexander";
const seedCohortHistory=(pid,cohort_id,cohort_name,by,at)=>([{action:"ASSIGN",cohort_id,cohort_name,reason:"Initial enrollment",by,at}]);

const SEED_PARTICIPANTS=[
  {id:"CT-2026-0001",first:"Marcus",last:"Johnson",dob:"1994-05-12",gender:"Male",race:"Black / African American",hispanic:false,lang:"English",email:"marcus.j@email.com",phone:"202-555-0101",dc:true,ward:7,zip:"20019",veteran:false,prior_ed:"High School Diploma",program_id:2,cohort_id:2,status:"Active",funding:"WIOA",govt_funded:true,enroll_date:"2026-03-09",hours_req:100,hours_done:42,att:92,score:78,academic_warning:false,loa:false,loa_return:null,withdrawal_date:null,withdrawal_reason:"",completion_date:null,cert_result:null,employer:null,tuition:1800,paid:1800,balance:0,payment_status:"Paid",staff_notes:"Strong progress.",
   cohort_history:[{action:"ASSIGN",cohort_id:2,cohort_name:"Security+ — Spring 2026",reason:"Initial enrollment",by:MA,at:"2026-03-09 09:00"}],
   docs:{enrollment:true,id:true,ferpa:true,handbook:true,tabe:true},
   doc_files:{
     enrollment:mkDocFile("EnrollmentAgreement_Marcus.pdf",142000,MA,"2026-03-09 08:30","docs/CT-2026-0001/enrollment.pdf"),
     id:mkDocFile("DriversLicense_Marcus.pdf",88000,MA,"2026-03-09 08:31","docs/CT-2026-0001/id.pdf"),
     ferpa:mkDocFile("FERPA_Marcus.pdf",65000,MA,"2026-03-09 08:32","docs/CT-2026-0001/ferpa.pdf"),
     handbook:mkDocFile("HandbookAck_Marcus.pdf",55000,MA,"2026-03-09 09:00","docs/CT-2026-0001/handbook.pdf"),
     tabe:mkDocFile("TABE_Marcus.pdf",210000,MA,"2026-03-09 09:15","docs/CT-2026-0001/tabe.pdf"),
   },edit_count:0,last_edited_by:"",last_edited_at:""},

  {id:"CT-2026-0002",first:"Tamara",last:"Williams",dob:"1998-11-03",gender:"Female",race:"Black / African American",hispanic:false,lang:"English",email:"tamara.w@email.com",phone:"202-555-0102",dc:true,ward:8,zip:"20020",veteran:false,prior_ed:"Some College",program_id:1,cohort_id:1,status:"Active",funding:"DC WIC",govt_funded:true,enroll_date:"2026-01-13",hours_req:40,hours_done:28,att:85,score:72,academic_warning:false,loa:false,loa_return:null,withdrawal_date:null,withdrawal_reason:"",completion_date:null,cert_result:null,employer:null,tuition:600,paid:600,balance:0,payment_status:"Paid",staff_notes:"",
   cohort_history:[{action:"ASSIGN",cohort_id:1,cohort_name:"Digital Lit — Winter 2026",reason:"Initial enrollment",by:MA,at:"2026-01-13 09:00"}],
   docs:{enrollment:true,id:true,ferpa:true,handbook:true,tabe:false},
   doc_files:{
     enrollment:mkDocFile("Enrollment_Tamara.pdf",140000,MA,"2026-01-13 09:00","docs/CT-2026-0002/enrollment.pdf"),
     id:mkDocFile("ID_Tamara.jpg",95000,MA,"2026-01-13 09:01","docs/CT-2026-0002/id.jpg"),
     ferpa:mkDocFile("FERPA_Tamara.pdf",64000,MA,"2026-01-13 09:02","docs/CT-2026-0002/ferpa.pdf"),
     handbook:mkDocFile("Handbook_Tamara.pdf",54000,MA,"2026-01-13 09:10","docs/CT-2026-0002/handbook.pdf"),
     tabe:null,
   },edit_count:0,last_edited_by:"",last_edited_at:""},

  {id:"CT-2026-0003",first:"Devon",last:"Carter",dob:"1990-07-22",gender:"Male",race:"Black / African American",hispanic:false,lang:"English",email:"devon.c@email.com",phone:"202-555-0103",dc:true,ward:5,zip:"20011",veteran:true,prior_ed:"Associate Degree",program_id:3,cohort_id:3,status:"Active",funding:"WIOA",govt_funded:true,enroll_date:"2026-03-23",hours_req:40,hours_done:8,att:74,score:65,academic_warning:true,loa:false,loa_return:null,withdrawal_date:null,withdrawal_reason:"",completion_date:null,cert_result:null,employer:null,tuition:950,paid:475,balance:475,payment_status:"Partial",staff_notes:"CAP initiated 3/28.",
   cohort_history:[{action:"ASSIGN",cohort_id:3,cohort_name:"Drone Pilot — Spring 2026",reason:"Initial enrollment",by:MA,at:"2026-03-23 09:00"}],
   docs:{enrollment:true,id:true,ferpa:false,handbook:true,tabe:false},
   doc_files:{
     enrollment:mkDocFile("Enrollment_Devon.pdf",138000,MA,"2026-03-23 08:00","docs/CT-2026-0003/enrollment.pdf"),
     id:mkDocFile("ID_Devon.pdf",90000,MA,"2026-03-23 08:01","docs/CT-2026-0003/id.pdf"),
     ferpa:null,
     handbook:mkDocFile("Handbook_Devon.pdf",52000,MA,"2026-03-23 08:05","docs/CT-2026-0003/handbook.pdf"),
     tabe:null,
   },edit_count:1,last_edited_by:"Anthony Pryor",last_edited_at:"2026-03-28 10:15"},

  {id:"CT-2026-0004",first:"Keisha",last:"Monroe",dob:"1996-03-14",gender:"Female",race:"Black / African American",hispanic:false,lang:"English",email:"keisha.m@email.com",phone:"202-555-0104",dc:true,ward:6,zip:"20032",veteran:false,prior_ed:"High School Diploma",program_id:5,cohort_id:5,status:"Completed",funding:"Self-Pay",govt_funded:false,enroll_date:"2026-01-27",hours_req:45,hours_done:45,att:96,score:88,academic_warning:false,loa:false,loa_return:null,withdrawal_date:null,withdrawal_reason:"",completion_date:"2026-03-07",cert_result:"Pass",employer:"Marriott Marquis DC",tuition:350,paid:350,balance:0,payment_status:"Paid",staff_notes:"Hired within 2 weeks.",
   cohort_history:[{action:"ASSIGN",cohort_id:5,cohort_name:"ServSafe — Winter 2026",reason:"Initial enrollment",by:MA,at:"2026-01-27 09:00"}],
   docs:{enrollment:true,id:true,ferpa:true,handbook:true,tabe:true},
   doc_files:{
     enrollment:mkDocFile("Enrollment_Keisha.pdf",141000,MA,"2026-01-27 09:00","docs/CT-2026-0004/enrollment.pdf"),
     id:mkDocFile("ID_Keisha.jpg",87000,MA,"2026-01-27 09:01","docs/CT-2026-0004/id.jpg"),
     ferpa:mkDocFile("FERPA_Keisha.pdf",63000,MA,"2026-01-27 09:02","docs/CT-2026-0004/ferpa.pdf"),
     handbook:mkDocFile("Handbook_Keisha.pdf",53000,MA,"2026-01-27 09:10","docs/CT-2026-0004/handbook.pdf"),
     tabe:mkDocFile("TABE_Keisha.pdf",205000,MA,"2026-01-27 10:00","docs/CT-2026-0004/tabe.pdf"),
   },edit_count:0,last_edited_by:"",last_edited_at:""},

  {id:"CT-2026-0005",first:"Jordan",last:"Pierce",dob:"1993-09-08",gender:"Non-binary",race:"Hispanic / Latino",hispanic:true,lang:"Spanish",email:"jordan.p@email.com",phone:"202-555-0105",dc:true,ward:1,zip:"20001",veteran:false,prior_ed:"Bachelor's Degree",program_id:6,cohort_id:6,status:"Active",funding:"WIOA",govt_funded:true,enroll_date:"2026-03-16",hours_req:40,hours_done:12,att:88,score:82,academic_warning:false,loa:false,loa_return:null,withdrawal_date:null,withdrawal_reason:"",completion_date:null,cert_result:null,employer:null,tuition:750,paid:750,balance:0,payment_status:"Paid",staff_notes:"",
   cohort_history:[{action:"ASSIGN",cohort_id:6,cohort_name:"AI Fund — Spring 2026",reason:"Initial enrollment",by:MA,at:"2026-03-16 09:00"}],
   docs:{enrollment:true,id:true,ferpa:true,handbook:true,tabe:false},
   doc_files:{
     enrollment:mkDocFile("Enrollment_Jordan.pdf",139000,MA,"2026-03-16 09:00","docs/CT-2026-0005/enrollment.pdf"),
     id:mkDocFile("ID_Jordan.pdf",88000,MA,"2026-03-16 09:01","docs/CT-2026-0005/id.pdf"),
     ferpa:mkDocFile("FERPA_Jordan.pdf",62000,MA,"2026-03-16 09:02","docs/CT-2026-0005/ferpa.pdf"),
     handbook:mkDocFile("Handbook_Jordan.pdf",51000,MA,"2026-03-16 09:10","docs/CT-2026-0005/handbook.pdf"),
     tabe:null,
   },edit_count:0,last_edited_by:"",last_edited_at:""},

  {id:"CT-2026-0006",first:"Aaliyah",last:"Thompson",dob:"2001-01-19",gender:"Female",race:"Black / African American",hispanic:false,lang:"English",email:"aaliyah.t@email.com",phone:"202-555-0106",dc:true,ward:4,zip:"20010",veteran:false,prior_ed:"High School Diploma",program_id:4,cohort_id:4,status:"LOA",funding:"DC WIC",govt_funded:true,enroll_date:"2026-01-20",hours_req:40,hours_done:20,att:78,score:68,academic_warning:true,loa:true,loa_return:"2026-04-10",withdrawal_date:null,withdrawal_reason:"",completion_date:null,cert_result:null,employer:null,tuition:450,paid:200,balance:250,payment_status:"Partial",staff_notes:"LOA approved 3/1. Family medical emergency.",
   cohort_history:[{action:"ASSIGN",cohort_id:4,cohort_name:"Guest Service — Winter 2026",reason:"Initial enrollment",by:MA,at:"2026-01-20 09:00"}],
   docs:{enrollment:true,id:true,ferpa:true,handbook:false,tabe:false},
   doc_files:{
     enrollment:mkDocFile("Enrollment_Aaliyah.pdf",140000,MA,"2026-01-20 08:30","docs/CT-2026-0006/enrollment.pdf"),
     id:mkDocFile("ID_Aaliyah.jpg",92000,MA,"2026-01-20 08:31","docs/CT-2026-0006/id.jpg"),
     ferpa:mkDocFile("FERPA_Aaliyah.pdf",61000,MA,"2026-01-20 08:32","docs/CT-2026-0006/ferpa.pdf"),
     handbook:null,
     tabe:null,
   },edit_count:2,last_edited_by:"Dr. Monique Barr",last_edited_at:"2026-03-01 11:30"},
];

const buildAttendance=()=>{
  const rec={};
  const c2d=["2026-03-09","2026-03-10","2026-03-11","2026-03-12","2026-03-13","2026-03-16","2026-03-17","2026-03-18"];
  const c2s={"CT-2026-0001":["P","P","P","P","T","P","P","P"],"CT-2026-0005":["P","A","P","P","A","A","P","P"]};
  c2d.forEach((date,i)=>{
    const key=`2_${i+1}`;
    rec[key]={cohort_id:2,session:i+1,date,topic:`Security+ — Session ${i+1}`,pids:["CT-2026-0001","CT-2026-0005"],rows:{}};
    ["CT-2026-0001","CT-2026-0005"].forEach(pid=>{
      rec[key].rows[pid]={status:c2s[pid][i],original:c2s[pid][i],corrected:false,corr_reason:"",corr_by:"",corr_ts:""};
    });
  });
  const c1d=["2026-01-13","2026-01-14","2026-01-15","2026-01-16","2026-01-20","2026-01-21","2026-01-22","2026-01-27"];
  const c1s={"CT-2026-0003":["P","P","P","P","P","P","P","P"],"CT-2026-0008":["P","P","A","P","P","E","P","A"]};
  c1d.forEach((date,i)=>{
    const key=`1_${i+1}`;
    rec[key]={cohort_id:1,session:i+1,date,topic:`Digital Lit — Session ${i+1}`,pids:["CT-2026-0003","CT-2026-0008"],rows:{}};
    ["CT-2026-0003","CT-2026-0008"].forEach(pid=>{
      rec[key].rows[pid]={status:c1s[pid][i],original:c1s[pid][i],corrected:false,corr_reason:"",corr_by:"",corr_ts:""};
    });
  });
  return rec;
};

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────
const ts=()=>new Date().toLocaleString("en-US",{month:"short",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit"});
const sapCheck=(att,score)=>att>=80&&score>=70;
const mono={fontFamily:"'IBM Plex Mono',ui-monospace,monospace"};
const fmtBytes=(b)=>{if(!b)return"";if(b<1024)return b+"B";if(b<1048576)return(b/1024).toFixed(0)+"KB";return(b/1048576).toFixed(1)+"MB";};
const statusColor=(s)=>({P:{bg:T.greenBg,fg:T.green,bd:T.greenBd},T:{bg:T.amberBg,fg:T.amber,bd:T.amberBd},E:{bg:T.purpleBg,fg:T.purple,bd:T.purpleBd},A:{bg:T.redBg,fg:T.red,bd:T.redBd}}[s]||{bg:"#f1f5f9",fg:T.textMid,bd:T.border});
const enrollBadge=(s)=>({"Active":{bg:T.blueLight,fg:T.blue,bd:"#93c5fd"},"Completed":{bg:T.greenBg,fg:T.green,bd:T.greenBd},"Withdrawn":{bg:T.redBg,fg:T.red,bd:T.redBd},"LOA":{bg:T.purpleBg,fg:T.purple,bd:T.purpleBd}}[s]||{bg:"#f1f5f9",fg:T.textMid,bd:T.border});
const calcRefund=(tuition,pctDone)=>{if(pctDone<10)return tuition;if(pctDone<25)return tuition*.75;if(pctDone<50)return tuition*.5;if(pctDone<75)return tuition*.25;return 0;};

const validateFile=(file)=>{
  const maxBytes=MAX_FILE_MB*1024*1024;
  const ext="."+file.name.split(".").pop().toLowerCase();
  const allowed=[".pdf",".docx",".doc",".jpg",".jpeg",".png"];
  if(!allowed.includes(ext))return`File type not allowed. Accepted: ${allowed.join(", ")}`;
  if(file.size>maxBytes)return`File too large. Maximum: ${MAX_FILE_MB}MB`;
  return null;
};

// ─────────────────────────────────────────────
// DESIGN PRIMITIVES
// ─────────────────────────────────────────────
const Badge=({s,small})=>{const c=enrollBadge(s);return <span style={{background:c.bg,color:c.fg,border:`1px solid ${c.bd}`,borderRadius:4,padding:small?"1px 6px":"2px 8px",fontSize:small?10:11,fontWeight:700,whiteSpace:"nowrap"}}>{s}</span>;};
const AttCell=({status,corrected,onClick,size=28})=>{
  const c=statusColor(status);
  return <div onClick={onClick} style={{width:size,height:size,borderRadius:5,flexShrink:0,background:c.bg,border:`2px solid ${corrected?T.orange:c.bd}`,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:900,fontSize:size>24?13:11,color:c.fg,cursor:onClick?"pointer":"default",userSelect:"none",position:"relative",boxShadow:corrected?`inset 2px -2px 0 ${T.orange}`:undefined}}>{status}{corrected&&<span style={{position:"absolute",bottom:1,right:1,width:5,height:5,borderRadius:99,background:T.orange}}/>}</div>;
};
const Bar=({val,max=100,h=4,noLabel})=>{const pct=Math.min((val/max)*100,100);const c=pct>=80?"#16a34a":pct>=60?"#d97706":"#dc2626";return <div style={{display:"flex",alignItems:"center",gap:5}}><div style={{flex:1,background:"#e2e8f0",borderRadius:99,height:h,overflow:"hidden"}}><div style={{width:`${pct}%`,height:"100%",background:c,borderRadius:99,transition:"width .3s"}}/></div>{!noLabel&&<span style={{fontSize:10,fontWeight:800,color:c,minWidth:28,textAlign:"right",...mono}}>{val}%</span>}</div>;};
const Kpi=({label,val,sub,color,alert,icon})=><div style={{background:T.panel,borderRadius:10,padding:"12px 16px",border:`1px solid ${alert?T.redBd:T.border}`,borderLeft:`3px solid ${alert?T.red:color||T.blue}`}}><div style={{fontSize:10,fontWeight:700,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em",marginBottom:3}}>{icon&&<span style={{marginRight:4}}>{icon}</span>}{label}</div><div style={{fontSize:22,fontWeight:900,color:alert?T.red:T.text,lineHeight:1,...mono}}>{val}</div>{sub&&<div style={{fontSize:10,color:alert?T.red:T.textMid,marginTop:2}}>{sub}</div>}</div>;
const inputBase={width:"100%",padding:"7px 10px",borderRadius:6,fontSize:13,background:"#f8fafc",color:T.text,fontFamily:"inherit",border:`1px solid ${T.borderMid}`,boxSizing:"border-box",outline:"none"};
const FInput=(props)=><input style={{...inputBase,...(props.style||{})}} {...props}/>;
const FSelect=({children,...props})=><select style={{...inputBase,...(props.style||{})}} {...props}>{children}</select>;
const FTextarea=(props)=><textarea style={{...inputBase,resize:"vertical"}} rows={3} {...props}/>;
const Field=({label,required,hint,children,span})=><div style={{display:"flex",flexDirection:"column",gap:3,...(span?{gridColumn:`span ${span}`}:{})}}><label style={{fontSize:10,fontWeight:700,color:T.textMid,textTransform:"uppercase",letterSpacing:".05em"}}>{label}{required&&<span style={{color:T.red,marginLeft:2}}>*</span>}</label>{children}{hint&&<span style={{fontSize:10,color:T.textSoft}}>{hint}</span>}</div>;
const Btn=({children,variant="primary",sm,onClick,disabled,style:sx,...rest})=>{const v={primary:{bg:T.blue,fg:"#fff",bd:T.blue},secondary:{bg:"#fff",fg:T.text,bd:T.borderMid},danger:{bg:T.red,fg:"#fff",bd:T.red},success:{bg:T.green,fg:"#fff",bd:T.green},ghost:{bg:"transparent",fg:T.blue,bd:T.blue},warn:{bg:"#b45309",fg:"#fff",bd:"#b45309"},upload:{bg:"#0e7490",fg:"#fff",bd:"#0e7490"}}[variant]||{};return <button onClick={onClick} disabled={disabled} {...rest} style={{background:disabled?"#e2e8f0":v.bg,color:disabled?T.textSoft:v.fg,border:`1px solid ${disabled?T.border:v.bd}`,borderRadius:6,padding:sm?"5px 10px":"8px 14px",fontSize:sm?11:13,fontWeight:700,cursor:disabled?"not-allowed":"pointer",fontFamily:"inherit",whiteSpace:"nowrap",transition:"opacity .15s",...sx}}>{children}</button>;};
const TabBar=({tabs,active,onChange})=><div style={{display:"flex",gap:2,background:"#f1f5f9",padding:3,borderRadius:8,flexWrap:"wrap"}}>{tabs.map(t=><button key={t.id} onClick={()=>onChange(t.id)} style={{background:active===t.id?T.panel:"transparent",color:active===t.id?T.navy:T.textMid,border:`1px solid ${active===t.id?T.border:"transparent"}`,borderRadius:6,padding:"5px 12px",fontSize:12,fontWeight:700,cursor:"pointer",boxShadow:active===t.id?"0 1px 3px rgba(0,0,0,.08)":"none",transition:"all .15s"}}>{t.label}</button>)}</div>;
const SectionHead=({children,action})=><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",borderBottom:`2px solid ${T.border}`,paddingBottom:6,marginBottom:12,marginTop:18}}><span style={{fontSize:10,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".07em"}}>{children}</span>{action}</div>;
const Callout=({type="info",children})=>{const c={info:{bg:T.blueFaint,bd:"#bfdbfe",fg:T.blue},warn:{bg:T.amberBg,bd:T.amberBd,fg:T.amber},danger:{bg:T.redBg,bd:T.redBd,fg:T.red},success:{bg:T.greenBg,bd:T.greenBd,fg:T.green}}[type];return <div style={{background:c.bg,border:`1px solid ${c.bd}`,borderRadius:7,padding:"9px 13px",fontSize:12,color:c.fg,lineHeight:1.5}}>{children}</div>;};

const formatAuditTs=(t)=>{
  if(!t)return"";
  if(typeof t==="string"&&!t.includes("T"))return t;
  return new Date(t).toLocaleString("en-US",{month:"short",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit"});
};

// ─────────────────────────────────────────────
// AUDIT HOOK
// ─────────────────────────────────────────────
const useAuditLog=()=>{
  const [log,setLog]=useState([]);
  useEffect(()=>{
    fetchAuditLog()
      .then((data)=>setLog((data||[]).map((e)=>({...e,ts:formatAuditTs(e.ts)}))))
      .catch((err)=>console.error("Audit log load failed:",err));
  },[]);
  const add=useCallback((action,entity,eid,summary,by,sensitive=false)=>{
    const tsStr=ts();
    insertAuditLog({action,entity,eid,summary,by,sensitive,ts:new Date().toISOString()});
    setLog((l)=>[{id:l.length+1,ts:tsStr,action,entity,eid,summary,by,sensitive},...l].slice(0,500));
  },[]);
  return {log,add};
};

// ─────────────────────────────────────────────
// DRAWER
// ─────────────────────────────────────────────
const Drawer=({open,onClose,title,subtitle,width=720,children})=>(
  <>
    {open&&<div onClick={onClose} style={{position:"fixed",inset:0,background:"rgba(0,0,0,.35)",zIndex:400}}/>}
    <div style={{position:"fixed",top:0,right:0,bottom:0,width,maxWidth:"95vw",background:T.panel,zIndex:401,display:"flex",flexDirection:"column",transform:open?"translateX(0)":"translateX(100%)",transition:"transform .25s cubic-bezier(.4,0,.2,1)",boxShadow:"-8px 0 40px rgba(0,0,0,.15)"}}>
      <div style={{padding:"16px 20px 14px",borderBottom:`1px solid ${T.border}`,flexShrink:0,background:T.navyAlt,display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
        <div><div style={{fontWeight:800,fontSize:14,color:"#fff"}}>{title}</div>{subtitle&&<div style={{fontSize:11,color:"rgba(255,255,255,.55)",marginTop:2}}>{subtitle}</div>}</div>
        <button onClick={onClose} style={{background:"rgba(255,255,255,.12)",border:"none",color:"#fff",width:28,height:28,borderRadius:6,cursor:"pointer",fontSize:16,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>✕</button>
      </div>
      <div style={{flex:1,overflowY:"auto",padding:"0 20px 20px"}}>{children}</div>
    </div>
  </>
);

const Mini=({title,onClose,children,wide})=>(
  <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.4)",zIndex:500,display:"flex",alignItems:"flex-start",justifyContent:"center",padding:"40px 16px",overflowY:"auto"}}>
    <div style={{background:T.panel,borderRadius:12,width:"100%",maxWidth:wide?600:460,boxShadow:"0 20px 60px rgba(0,0,0,.25)"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"14px 20px",borderBottom:`1px solid ${T.border}`}}>
        <span style={{fontWeight:800,fontSize:14,color:T.text}}>{title}</span>
        <button onClick={onClose} style={{background:"none",border:"none",fontSize:18,color:T.textSoft,cursor:"pointer",padding:"0 4px"}}>✕</button>
      </div>
      <div style={{padding:"18px 20px"}}>{children}</div>
    </div>
  </div>
);

// ─────────────────────────────────────────────
// DOCUMENT UPLOAD ZONE
// ─────────────────────────────────────────────
const DropZone=({docType,currentFile,onUpload,onRemove,uploadedBy,disabled})=>{
  const fileRef=useRef();
  const [dragging,setDragging]=useState(false);
  const [uploadState,setUploadState]=useState(null); // null | "uploading" | "error"
  const [errorMsg,setErrorMsg]=useState("");

  const handleFile=(file)=>{
    const err=validateFile(file);
    if(err){setErrorMsg(err);setUploadState("error");return;}
    setUploadState("uploading");
    // Simulate upload (replace with real API call)
    setTimeout(()=>{
      const fakeRef={
        name:file.name,
        size:file.size,
        uploaded_by:uploadedBy||"Admin",
        uploaded_at:ts(),
        storage_ref:`docs/${file.name}`,
        upload_id:`UPL-${Math.floor(Math.random()*9000)+1000}`,
      };
      onUpload(fakeRef);
      setUploadState(null);
      setErrorMsg("");
    },900);
  };

  const onDrop=(e)=>{e.preventDefault();setDragging(false);if(disabled)return;const f=e.dataTransfer.files[0];if(f)handleFile(f);};
  const onInput=(e)=>{const f=e.target.files[0];if(f)handleFile(f);};

  if(currentFile){
    const ext=currentFile.name.split(".").pop().toLowerCase();
    const isImg=["jpg","jpeg","png"].includes(ext);
    return(
      <div style={{background:T.greenBg,border:`1px solid ${T.greenBd}`,borderRadius:8,padding:"11px 14px"}}>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{fontSize:20,flexShrink:0}}>{isImg?"🖼️":"📄"}</div>
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontSize:12,fontWeight:700,color:T.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{currentFile.name}</div>
            <div style={{fontSize:10,color:T.textSoft,marginTop:2}}>{fmtBytes(currentFile.size)} · Uploaded by {currentFile.uploaded_by} · {currentFile.uploaded_at}</div>
            <div style={{fontSize:10,color:T.textSoft,...mono,marginTop:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{currentFile.storage_ref}</div>
          </div>
          <div style={{display:"flex",gap:6,flexShrink:0}}>
            <span style={{fontSize:10,fontWeight:700,color:T.green,background:"#fff",border:`1px solid ${T.greenBd}`,borderRadius:4,padding:"2px 8px"}}>✓ On File</span>
            {!disabled&&<button onClick={onRemove} title="Remove file" style={{background:T.redBg,border:`1px solid ${T.redBd}`,borderRadius:4,color:T.red,cursor:"pointer",fontSize:10,fontWeight:700,padding:"2px 8px"}}>Remove</button>}
          </div>
        </div>
      </div>
    );
  }

  return(
    <div>
      <div
        onDragOver={(e)=>{e.preventDefault();if(!disabled)setDragging(true);}}
        onDragLeave={()=>setDragging(false)}
        onDrop={onDrop}
        onClick={()=>!disabled&&fileRef.current.click()}
        style={{
          border:`2px dashed ${dragging?T.blue:uploadState==="error"?T.red:T.borderMid}`,
          borderRadius:8,padding:"20px 16px",textAlign:"center",cursor:disabled?"not-allowed":"pointer",
          background:dragging?T.blueFaint:uploadState==="error"?T.redBg:T.panelAlt,
          transition:"all .15s",
        }}>
        <input ref={fileRef} type="file" accept={docType.accept} style={{display:"none"}} onChange={onInput}/>
        {uploadState==="uploading"?
          <div style={{fontSize:12,color:T.blue,fontWeight:700}}>⏳ Uploading…</div>:
          <>
            <div style={{fontSize:22,marginBottom:4}}>📂</div>
            <div style={{fontSize:12,fontWeight:700,color:uploadState==="error"?T.red:T.textMid}}>
              {uploadState==="error"?errorMsg:"Click or drag file here to upload"}
            </div>
            <div style={{fontSize:10,color:T.textSoft,marginTop:3}}>Accepted: {docType.accept} · Max {MAX_FILE_MB}MB</div>
          </>
        }
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────
// PARTICIPANT EDIT DRAWER (V5 — with doc upload)
// ─────────────────────────────────────────────
const ParticipantDrawer=({participant,onSave,onClose,addAudit,uploadedBy="Margaret Alexander",cohorts,attendance={}})=>{
  const [tab,setTab]=useState("profile");
  const [form,setForm]=useState({...participant,doc_files:{...participant.doc_files}});
  const [dirty,setDirty]=useState({});
  const [withdrawConfirm,setWithdrawConfirm]=useState(false);
  const [cohortAction,setCohortAction]=useState(null);
  const [cohortReason,setCohortReason]=useState("");
  const [cohortNotes,setCohortNotes]=useState("");
  const [cohortBy,setCohortBy]=useState(STAFF[0]);
  const [cohortTarget,setCohortTarget]=useState("");
  const [cohortConfirm,setCohortConfirm]=useState(false);
  const [academicCohortId,setAcademicCohortId]=useState("");

  const prog=PROGRAMS.find(p=>p.id===form.program_id);

  useEffect(()=>{
    const ids=new Set();
    if(form.cohort_id)ids.add(form.cohort_id);
    (form.cohort_history||[]).forEach(h=>{if(h.cohort_id)ids.add(h.cohort_id);});
    const pc=(cohorts||[]).filter(c=>ids.has(c.id));
    setAcademicCohortId(pc.length===1?pc[0].id:(form.cohort_id||""));
  },[participant?.id,form.cohort_id,form.cohort_history,cohorts]);

  const academicLiveStats=useMemo(()=>{
    if(!academicCohortId)return null;
    const cid=+academicCohortId;
    const sessionEntries=Object.entries(attendance).filter(([k])=>k.startsWith(`${cid}_`));
    if(sessionEntries.length===0)return null;
    const pid=participant.id;
    let P=0,T=0,A=0,E=0,corrections=0,total=0;
    sessionEntries.forEach(([,session])=>{
      const row=session.rows?.[pid];
      if(!row)return;
      total++;
      if(row.status==="P")P++;
      else if(row.status==="T")T++;
      else if(row.status==="A")A++;
      else if(row.status==="E")E++;
      if(row.corrected)corrections++;
    });
    const denominator=total-E;
    const rate=denominator>0?Math.round(((P+T)/denominator)*1000)/10:0;
    return{P,T,A,E,corrections,total,sessionsTotal:sessionEntries.length,rate};
  },[academicCohortId,attendance,participant.id]);
  const sap=sapCheck(form.att,form.score);
  const docsCount=Object.values(form.docs).filter(Boolean).length;
  const missingReq=DOC_TYPES.filter(d=>d.req&&!form.docs[d.key]);
  const changed=Object.keys(dirty).length>0;

  const set=(k,v)=>{
    setForm(f=>{
      const prev=f[k];
      if(JSON.stringify(prev)===JSON.stringify(v))return f;
      setDirty(d=>{
        const nd={...d};
        if(JSON.stringify(participant[k])===JSON.stringify(v))delete nd[k];
        else nd[k]={from:participant[k],to:v};
        return nd;
      });
      return {...f,[k]:v};
    });
  };

  const handleDocUpload=(docKey,fileRef)=>{
    const newFiles={...form.doc_files,[docKey]:fileRef};
    const newDocs={...form.docs,[docKey]:true};
    setForm(f=>({...f,doc_files:newFiles,docs:newDocs}));
    setDirty(d=>({...d,[`doc_${docKey}`]:{from:"missing",to:fileRef.name}}));
    const docDef=DOC_TYPES.find(d=>d.key===docKey);
    addAudit("DOC_UPLOAD","participant_documents",`${participant.id}/${docKey}`,
      `${docDef?.label||docKey} uploaded for ${participant.first} ${participant.last}: ${fileRef.name} (${fmtBytes(fileRef.size)})`,
      fileRef.uploaded_by,false);
  };

  const handleDocRemove=(docKey)=>{
    const prev=form.doc_files[docKey];
    const newFiles={...form.doc_files,[docKey]:null};
    const newDocs={...form.docs,[docKey]:false};
    setForm(f=>({...f,doc_files:newFiles,docs:newDocs}));
    setDirty(d=>({...d,[`doc_${docKey}`]:{from:prev?.name||"on_file",to:"removed"}}));
    const docDef=DOC_TYPES.find(d=>d.key===docKey);
    addAudit("DOC_REMOVE","participant_documents",`${participant.id}/${docKey}`,
      `${docDef?.label||docKey} removed for ${participant.first} ${participant.last}. Previous file: ${prev?.name||"unknown"}`,
      uploadedBy,true);
  };

  const save=()=>{
    onSave({...form,edit_count:(form.edit_count||0)+1,last_edited_by:uploadedBy,last_edited_at:ts()});
    Object.entries(dirty).forEach(([k,{from,to}])=>{
      if(!k.startsWith("doc_")){
        addAudit("UPDATE","participants",participant.id,`${k}: ${String(from)}→${String(to)}`,uploadedBy,["staff_notes","score","att"].includes(k));
      }
    });
    setDirty({});
    onClose();
  };

  const pctDone=prog?Math.round((form.hours_done/prog.hours)*100):0;
  const refundAmt=calcRefund(form.tuition,pctDone);
  const isSnap=isSnapProgram(form.program_id);

  const drawerTabs=[
    {id:"profile",label:"Profile"},
    {id:"enrollment",label:"Enrollment"},
    {id:"academic",label:"Academic"},
    {id:"status",label:"Status"},
    {id:"docs",label:`Documents ${docsCount<5?"⚠":"✓"}`},
    {id:"notes",label:"Notes"},
    ...(isSnap?[{id:"snap",label:"🥗 SNAP / ITA"}]:[]),
  ];

  return(
    <Drawer open title={`Edit: ${participant.first} ${participant.last}`}
      subtitle={`${participant.id} · ${PROGRAMS.find(p=>p.id===participant.program_id)?.short||"—"} · Last edited: ${participant.last_edited_at||"Never"}`}
      onClose={onClose} width={740}>

      <div style={{paddingTop:14}}>
        {/* SAP Banner */}
        {!sap&&form.status==="Active"&&<div style={{background:T.redBg,border:`1px solid ${T.redBd}`,borderRadius:8,padding:"9px 14px",marginBottom:12,fontSize:12,fontWeight:700,color:T.red}}>
          ⚠ SAP Not Met — {form.att<80?`Attendance ${form.att}% (min 80%)`:"Att OK"}{form.att<80&&form.score<70?" · ":""}{form.score<70?`Score ${form.score}% (min 70%)`:""}
        </div>}
        {missingReq.length>0&&<div style={{background:T.amberBg,border:`1px solid ${T.amberBd}`,borderRadius:8,padding:"9px 14px",marginBottom:12,fontSize:12,fontWeight:700,color:T.amber}}>
          ⚠ {missingReq.length} Required Doc{missingReq.length>1?"s":""} Missing: {missingReq.map(d=>d.label).join(", ")}
        </div>}

        <TabBar tabs={drawerTabs} active={tab} onChange={setTab}/>
        <div style={{marginTop:16}}>

          {/* PROFILE */}
          {tab==="profile"&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <Field label="First Name" required><FInput value={form.first} onChange={e=>set("first",e.target.value)}/></Field>
            <Field label="Last Name" required><FInput value={form.last} onChange={e=>set("last",e.target.value)}/></Field>
            <Field label="Date of Birth"><FInput type="date" value={form.dob||""} onChange={e=>set("dob",e.target.value)}/></Field>
            <Field label="Gender"><FInput value={form.gender||""} onChange={e=>set("gender",e.target.value)}/></Field>
            <Field label="Race / Ethnicity" hint="WIOA required">
              <FSelect value={form.race||""} onChange={e=>set("race",e.target.value)}>
                <option value="">Select…</option>{RACES.map(r=><option key={r}>{r}</option>)}
              </FSelect>
            </Field>
            <Field label="Hispanic / Latino"><FSelect value={form.hispanic?"yes":"no"} onChange={e=>set("hispanic",e.target.value==="yes")}><option value="yes">Yes</option><option value="no">No</option></FSelect></Field>
            <Field label="Email"><FInput type="email" value={form.email||""} onChange={e=>set("email",e.target.value)}/></Field>
            <Field label="Phone"><FInput value={form.phone||""} onChange={e=>set("phone",e.target.value)}/></Field>
            <Field label="Primary Language"><FInput value={form.lang||""} onChange={e=>set("lang",e.target.value)}/></Field>
            <Field label="Prior Education">
              <FSelect value={form.prior_ed||""} onChange={e=>set("prior_ed",e.target.value)}>
                <option value="">Select…</option>{EDUCATION_LEVELS.map(l=><option key={l}>{l}</option>)}
              </FSelect>
            </Field>
            <Field label="DC Resident"><FSelect value={form.dc?"yes":"no"} onChange={e=>set("dc",e.target.value==="yes")}><option value="yes">Yes</option><option value="no">No</option></FSelect></Field>
            <Field label="DC Ward"><FInput type="number" min={1} max={8} value={form.ward||""} onChange={e=>set("ward",+e.target.value)}/></Field>
            <Field label="ZIP Code"><FInput value={form.zip||""} onChange={e=>set("zip",e.target.value)}/></Field>
            <Field label="Veteran"><FSelect value={form.veteran?"yes":"no"} onChange={e=>set("veteran",e.target.value==="yes")}><option value="no">No</option><option value="yes">Yes</option></FSelect></Field>
          </div>}

          {/* ENROLLMENT */}
          {tab==="enrollment"&&(function(){
            const currentCohort=cohorts.find(c=>c.id===form.cohort_id);
            const availableCohorts=cohorts.filter(c=>c.prog===form.program_id&&c.id!==form.cohort_id&&(c.status||"Active")==="Active");
            const history=form.cohort_history||[];
            const commitAdd=()=>{
              if(!cohortTarget||!cohortReason)return;
              const newCohort=cohorts.find(c=>c.id===+cohortTarget);
              const entry={action:"ASSIGN",cohort_id:newCohort.id,cohort_name:newCohort.name,reason:cohortReason+(cohortNotes?` — ${cohortNotes}`:""),by:cohortBy,at:ts()};
              set("cohort_id",newCohort.id);
              set("cohort_history",[...history,entry]);
              addAudit("COHORT_ASSIGN","cohort_assignment_history",`${participant.id}/COHORT-${newCohort.id}`,`${participant.first} ${participant.last} added to "${newCohort.name}". `+(currentCohort?`Previous: "${currentCohort.name}". `:"No prior cohort. ")+`Reason: ${entry.reason}. By: ${cohortBy}.`,cohortBy,false);
              resetPanel();
            };
            const commitDrop=()=>{
              if(!cohortReason)return;
              const entry={action:"DROP",cohort_id:currentCohort?.id||null,cohort_name:currentCohort?.name||"—",reason:cohortReason+(cohortNotes?` — ${cohortNotes}`:""),by:cohortBy,at:ts()};
              set("cohort_id",null);
              set("cohort_history",[...history,entry]);
              addAudit("COHORT_DROP","cohort_assignment_history",`${participant.id}/COHORT-${currentCohort?.id}`,`${participant.first} ${participant.last} dropped from "${currentCohort?.name}". Reason: ${entry.reason}. By: ${cohortBy}.`,cohortBy,false);
              resetPanel();
            };
            const resetPanel=()=>{setCohortAction(null);setCohortReason("");setCohortNotes("");setCohortBy(STAFF[0]);setCohortTarget("");setCohortConfirm(false);};
            return <div style={{display:"flex",flexDirection:"column",gap:16}}>
              <div style={{background:currentCohort?T.blueFaint:T.panelAlt,border:`1px solid ${currentCohort?T.blueLight:T.border}`,borderRadius:10,padding:"12px 16px"}}>
                <div style={{fontSize:10,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em",marginBottom:8}}>Current Cohort</div>
                {currentCohort?<div style={{display:"flex",alignItems:"flex-start",gap:12}}>
                  <div style={{flex:1}}>
                    <div style={{fontWeight:800,fontSize:14,color:T.navy,marginBottom:3}}>{currentCohort.name}</div>
                    <div style={{fontSize:11,color:T.textMid,display:"flex",gap:12,flexWrap:"wrap"}}><span>📅 {currentCohort.start} → {currentCohort.end||"—"}</span><span>🖥 {currentCohort.delivery||"—"}</span><span>👤 {currentCohort.facilitator||"—"}</span></div>
                    {history.length>0&&(()=>{const last=[...history].reverse().find(h=>h.action==="ASSIGN");return last?<div style={{fontSize:10,color:T.textSoft,marginTop:5}}>Added {last.at} by {last.by} · Reason: {last.reason}</div>:null;})()}
                  </div>
                  <div style={{display:"flex",gap:6,flexShrink:0}}>
                    {availableCohorts.length>0&&<button onClick={()=>{resetPanel();setCohortAction("add");}} style={{padding:"6px 12px",borderRadius:6,fontSize:12,fontWeight:700,background:T.blueLight,color:T.blue,border:`1px solid ${T.blue}`,cursor:"pointer"}}>⇄ Transfer</button>}
                    <button onClick={()=>{resetPanel();setCohortAction("drop");}} style={{padding:"6px 12px",borderRadius:6,fontSize:12,fontWeight:700,background:T.redBg,color:T.red,border:`1px solid ${T.redBd}`,cursor:"pointer"}}>✕ Drop</button>
                  </div>
                </div>:<div style={{display:"flex",alignItems:"center",gap:12}}>
                  <div style={{flex:1,fontSize:12,color:T.textMid}}>Not assigned to any cohort.</div>
                  <button onClick={()=>{resetPanel();setCohortAction("add");}} style={{padding:"6px 14px",borderRadius:6,fontSize:12,fontWeight:700,background:T.blue,color:"#fff",border:"none",cursor:"pointer"}}>+ Add to Cohort</button>
                </div>}
              </div>
              {cohortAction==="add"&&<div style={{background:T.panelAlt,border:`1px solid ${T.border}`,borderRadius:10,padding:"14px 16px",display:"flex",flexDirection:"column",gap:12}}>
                <div style={{fontWeight:800,fontSize:13,color:T.navy}}>{currentCohort?"Transfer to Another Cohort":"Add to Cohort"}</div>
                {currentCohort&&<Callout type="warn">Transferring will <strong>remove</strong> this participant from &ldquo;{currentCohort.name}&rdquo; and assign them to the selected cohort. Both changes are logged to the audit trail.</Callout>}
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                  <Field label="Assign to Cohort" required span={2}>
                    <FSelect value={cohortTarget} onChange={e=>setCohortTarget(e.target.value)}>
                      <option value="">Select cohort…</option>
                      {availableCohorts.length>0?availableCohorts.map(c=><option key={c.id} value={c.id}>{c.name} ({(c.delivery||"—")} · {c.start})</option>):<option disabled>No active cohorts available for this program</option>}
                    </FSelect>
                  </Field>
                  <Field label="Reason" required span={2}>
                    <FSelect value={cohortReason} onChange={e=>setCohortReason(e.target.value)}><option value="">Select reason…</option>{COHORT_ASSIGN_REASONS.map(r=><option key={r}>{r}</option>)}</FSelect>
                  </Field>
                  {cohortReason==="Other — see notes"&&<Field label="Notes" required span={2}><FTextarea value={cohortNotes} onChange={e=>setCohortNotes(e.target.value)} placeholder="Describe the reason in detail…"/></Field>}
                  <Field label="Actioned By" required span={2}><FSelect value={cohortBy} onChange={e=>setCohortBy(e.target.value)}>{STAFF.map(s=><option key={s}>{s}</option>)}</FSelect></Field>
                </div>
                <div style={{display:"flex",gap:8,justifyContent:"flex-end"}}><Btn variant="secondary" sm onClick={resetPanel}>Cancel</Btn><Btn variant="primary" sm onClick={commitAdd} disabled={!cohortTarget||!cohortReason}>{currentCohort?"Confirm Transfer + Log":"Add to Cohort + Log"}</Btn></div>
              </div>}
              {cohortAction==="drop"&&<div style={{background:T.redBg,border:`1px solid ${T.redBd}`,borderRadius:10,padding:"14px 16px",display:"flex",flexDirection:"column",gap:12}}>
                <div style={{fontWeight:800,fontSize:13,color:T.red}}>Drop from Cohort</div>
                <Callout type="danger"><strong>{participant.first} {participant.last}</strong> will be removed from &ldquo;{currentCohort?.name}&rdquo;. They will remain enrolled in the program with no cohort assignment. This action is logged to the audit trail and cannot be undone without re-adding.</Callout>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                  <Field label="Reason for Drop" required span={2}><FSelect value={cohortReason} onChange={e=>setCohortReason(e.target.value)}><option value="">Select reason…</option>{COHORT_DROP_REASONS.map(r=><option key={r}>{r}</option>)}</FSelect></Field>
                  {cohortReason==="Other — see notes"&&<Field label="Notes" required span={2}><FTextarea value={cohortNotes} onChange={e=>setCohortNotes(e.target.value)} placeholder="Describe the reason in detail…"/></Field>}
                  <Field label="Actioned By" required span={2}><FSelect value={cohortBy} onChange={e=>setCohortBy(e.target.value)}>{STAFF.map(s=><option key={s}>{s}</option>)}</FSelect></Field>
                </div>
                {!cohortConfirm?<div style={{display:"flex",gap:8,justifyContent:"flex-end"}}><Btn variant="secondary" sm onClick={resetPanel}>Cancel</Btn><Btn variant="danger" sm onClick={()=>setCohortConfirm(true)} disabled={!cohortReason}>Confirm Drop</Btn></div>:<div style={{background:"#fff",border:`1px solid ${T.redBd}`,borderRadius:8,padding:"10px 14px",display:"flex",alignItems:"center",gap:10,justifyContent:"space-between"}}><span style={{fontSize:12,fontWeight:700,color:T.red}}>⚠ Are you sure? This will be logged and cannot be reversed without re-assigning.</span><div style={{display:"flex",gap:6}}><Btn variant="secondary" sm onClick={()=>setCohortConfirm(false)}>Back</Btn><Btn variant="danger" sm onClick={commitDrop}>Yes — Drop + Log Audit</Btn></div></div>}
              </div>}
              {history.length>0&&<div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10}}>
                <div style={{padding:"10px 16px",borderBottom:`1px solid ${T.border}`,fontSize:10,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em"}}>Cohort History — {history.length} event{history.length!==1?"s":""}</div>
                <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
                  <thead><tr style={{background:"#f8fafc"}}>{["Timestamp","Action","Cohort","Reason","By"].map(h=><th key={h} style={{padding:"7px 12px",textAlign:"left",fontSize:9,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em",borderBottom:`1px solid ${T.border}`}}>{h}</th>)}</tr></thead>
                  <tbody>{[...history].reverse().map((entry,i)=><tr key={i} style={{borderBottom:`1px solid ${T.border}`,background:entry.action==="DROP"?T.redBg:T.panel}}><td style={{padding:"8px 12px",...mono,fontSize:10,color:T.textSoft,whiteSpace:"nowrap"}}>{entry.at}</td><td style={{padding:"8px 12px"}}><span style={{display:"inline-block",borderRadius:4,padding:"2px 8px",fontSize:10,fontWeight:700,background:entry.action==="ASSIGN"?T.blueLight:T.redBg,color:entry.action==="ASSIGN"?T.blue:T.red,border:`1px solid ${entry.action==="ASSIGN"?"#93c5fd":T.redBd}`}}>{entry.action==="ASSIGN"?"➕ Added":"➖ Dropped"}</span></td><td style={{padding:"8px 12px",fontWeight:600,fontSize:12}}>{entry.cohort_name||"—"}</td><td style={{padding:"8px 12px",fontSize:11,color:T.textMid}}>{entry.reason}</td><td style={{padding:"8px 12px",fontSize:11,color:T.textMid}}>{entry.by}</td></tr>)}</tbody>
                </table>
              </div>}
              <div style={{borderTop:`1px solid ${T.border}`,paddingTop:16}}><div style={{fontSize:10,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em",marginBottom:12}}>Enrollment Details</div></div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                <Field label="Program" span={2}><FSelect value={form.program_id} onChange={e=>set("program_id",+e.target.value)}>{PROGRAMS.map(p=><option key={p.id} value={p.id}>{p.name} — {p.hours}h / ${p.tuition}</option>)}</FSelect></Field>
                <Field label="Funding Source" required><FSelect value={form.funding} onChange={e=>set("funding",e.target.value)}>{["WIOA","DC WIC","SNAP/ITA","Employer","Self-Pay","Scholarship","Other"].map(f=><option key={f}>{f}</option>)}</FSelect></Field>
                <Field label="Enrollment Date"><FInput type="date" value={form.enroll_date||""} onChange={e=>set("enroll_date",e.target.value)}/></Field>
                <Field label="Govt Funded"><FSelect value={form.govt_funded?"yes":"no"} onChange={e=>set("govt_funded",e.target.value==="yes")}><option value="yes">Yes</option><option value="no">No</option></FSelect></Field>
              </div>
              <div style={{borderTop:`1px solid ${T.border}`,paddingTop:16}}><div style={{fontSize:10,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em",marginBottom:12}}>Financials</div><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                <Field label="Tuition ($)"><FInput type="number" value={form.tuition} onChange={e=>set("tuition",+e.target.value)}/></Field>
                <Field label="Amount Paid ($)"><FInput type="number" value={form.paid} onChange={e=>set("paid",+e.target.value)}/></Field>
                <Field label="Balance" hint="Auto-calculated"><FInput value={`$${(form.tuition-form.paid).toLocaleString()}`} disabled style={{background:"#f1f5f9",color:T.textMid}}/></Field>
                <Field label="Payment Status"><FSelect value={form.payment_status} onChange={e=>set("payment_status",e.target.value)}>{["Paid","Partial","Pending","Waived","Scholarship"].map(s=><option key={s}>{s}</option>)}</FSelect></Field>
              </div></div>
            </div>;
          })()}

          {/* ACADEMIC */}
          {tab==="academic"&&(()=>{
            const participantCohorts=(()=>{
              const ids=new Set();
              if(form.cohort_id)ids.add(form.cohort_id);
              (form.cohort_history||[]).forEach(h=>{if(h.cohort_id)ids.add(h.cohort_id);});
              return (cohorts||[]).filter(c=>ids.has(c.id));
            })();
            const selectedCohort=cohorts.find(c=>c.id===+academicCohortId);
            const liveStats=academicLiveStats;
            const liveAtt=liveStats?liveStats.rate:form.att;
            const liveSap=sapCheck(liveAtt,form.score);
            const isSnapAcad=isSnapProgram(form.program_id);
            return (
              <div style={{display:"flex",flexDirection:"column",gap:14}}>
                {isSnapAcad?(
                  <div style={{background:T.blueFaint,border:`1px solid ${T.blueLight}`,borderRadius:8,padding:"11px 14px",display:"flex",gap:10,alignItems:"center"}}>
                    <span style={{fontSize:16}}>ℹ️</span>
                    <div>
                      <div style={{fontWeight:800,fontSize:13,color:T.blue}}>SNAP E&T — DOES Attendance Standards Apply</div>
                      <div style={{fontSize:11,color:T.textMid,marginTop:1}}>HELC SAP (80% att / 70% score) does not apply to this participant. Track attendance for DOES reporting purposes. Minimum: 80% attendance required by DOES SNAP E&T agreement.</div>
                    </div>
                  </div>
                ):(
                  <div style={{background:liveSap?T.greenBg:T.redBg,border:`1px solid ${liveSap?T.greenBd:T.redBd}`,borderRadius:8,padding:"11px 14px",display:"flex",gap:10,alignItems:"center"}}>
                    <span style={{fontSize:16}}>{liveSap?"✅":"❌"}</span>
                    <div>
                      <div style={{fontWeight:800,fontSize:13,color:liveSap?T.green:T.red}}>SAP: {liveSap?"Meeting Standards":"Below Threshold"}</div>
                      <div style={{fontSize:11,color:T.textMid,marginTop:1}}>Att ≥80% AND Score ≥70% required (HELC)</div>
                    </div>
                  </div>
                )}
                {participantCohorts.length>1?(
                  <div style={{background:T.panelAlt,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px 14px"}}>
                    <label style={{fontSize:10,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em",display:"block",marginBottom:6}}>View Stats For Cohort</label>
                    <FSelect value={academicCohortId} onChange={e=>setAcademicCohortId(e.target.value)} style={{width:"100%",fontSize:13}}>
                      <option value="">— Select cohort —</option>
                      {participantCohorts.map(c=><option key={c.id} value={c.id}>{c.name}{c.id===form.cohort_id?" (current)":" (past)"}</option>)}
                    </FSelect>
                    {selectedCohort&&<div style={{fontSize:11,color:T.textSoft,marginTop:6,display:"flex",gap:12,flexWrap:"wrap"}}><span>📅 {selectedCohort.start} → {selectedCohort.end||"—"}</span><span>🖥 {selectedCohort.delivery||"—"}</span><span>👤 {selectedCohort.facilitator||"—"}</span></div>}
                  </div>
                ):participantCohorts.length===1?(
                  <div style={{background:T.blueFaint,border:`1px solid ${T.blueLight}`,borderRadius:8,padding:"9px 14px",display:"flex",alignItems:"center",gap:10}}>
                    <span style={{fontSize:12}}>🗂</span>
                    <div>
                      <div style={{fontWeight:700,fontSize:12,color:T.navy}}>{participantCohorts[0].name}</div>
                      <div style={{fontSize:10,color:T.textSoft,marginTop:1,display:"flex",gap:10}}><span>{participantCohorts[0].delivery||"—"}</span><span>{participantCohorts[0].start} → {participantCohorts[0].end||"—"}</span><span>👤 {participantCohorts[0].facilitator||"—"}</span></div>
                    </div>
                  </div>
                ):(
                  <div style={{background:T.amberBg,border:`1px solid ${T.amberBd}`,borderRadius:8,padding:"9px 14px",fontSize:12,color:T.amber,fontWeight:600}}>⚠ Not assigned to any cohort — attendance stats unavailable from records. Academic fields below reflect manually entered values.</div>
                )}
                {liveStats&&selectedCohort&&(
                  <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,overflow:"hidden"}}>
                    <div style={{background:T.navyAlt,padding:"8px 14px",fontSize:10,fontWeight:800,color:"rgba(255,255,255,.8)",textTransform:"uppercase",letterSpacing:".06em",display:"flex",justifyContent:"space-between"}}>
                      <span>Live Attendance — {selectedCohort.name}</span>
                      <span style={{color:"rgba(255,255,255,.5)"}}>{liveStats.total} of {liveStats.sessionsTotal} sessions recorded</span>
                    </div>
                    <div style={{padding:"12px 14px 4px"}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:4}}>
                        <span style={{fontSize:11,fontWeight:700,color:T.textMid}}>Attendance Rate</span>
                        <span style={{...mono,fontSize:18,fontWeight:900,color:liveAtt>=80?T.green:T.red}}>{liveStats.rate}%</span>
                      </div>
                      <Bar val={liveStats.rate} h={8}/>
                      <div style={{fontSize:10,color:T.textSoft,marginTop:3}}>Min 80% required (HELC SAP) · P and T count; E excluded from denominator</div>
                    </div>
                    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:1,padding:"10px 14px 14px"}}>
                      {[{label:"Present",val:liveStats.P,color:T.green,bg:T.greenBg,bd:T.greenBd},{label:"Tardy",val:liveStats.T,color:T.amber,bg:T.amberBg,bd:T.amberBd},{label:"Excused",val:liveStats.E,color:T.purple,bg:T.purpleBg,bd:T.purpleBd},{label:"Absent",val:liveStats.A,color:T.red,bg:T.redBg,bd:T.redBd}].map(s=>(
                        <div key={s.label} style={{background:s.bg,border:`1px solid ${s.bd}`,borderRadius:8,padding:"10px 8px",textAlign:"center"}}>
                          <div style={{fontSize:22,fontWeight:900,color:s.color,...mono}}>{s.val}</div>
                          <div style={{fontSize:9,fontWeight:700,color:s.color,textTransform:"uppercase",letterSpacing:".05em",marginTop:2}}>{s.label}</div>
                        </div>
                      ))}
                    </div>
                    {liveStats.corrections>0&&<div style={{borderTop:`1px solid ${T.border}`,padding:"7px 14px",fontSize:10,color:T.orange,fontWeight:700}}>✎ {liveStats.corrections} attendance correction{liveStats.corrections>1?"s":""} on record for this cohort</div>}
                  </div>
                )}
                {academicCohortId&&!liveStats&&(
                  <div style={{background:T.panelAlt,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px 14px",fontSize:12,color:T.textSoft,textAlign:"center"}}>No attendance sessions recorded yet for this cohort. Stats will appear once sessions are entered in the Attendance tab.</div>
                )}
                <div style={{borderTop:`1px solid ${T.border}`,paddingTop:14,display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                  <Field label="Attendance %" hint={liveStats?"Auto-computed from session records above":"P and T count toward rate"}>
                    <FInput type="number" min={0} max={100} value={liveStats?liveStats.rate:form.att} onChange={e=>set("att",+e.target.value)} disabled={!!liveStats} style={liveStats?{background:"#f1f5f9",color:T.textMid}:{}}/>
                    <Bar val={liveStats?liveStats.rate:form.att} h={6}/>
                    {liveStats&&<div style={{fontSize:10,color:T.textSoft,marginTop:2}}>Calculated from attendance records · edit sessions in Attendance tab</div>}
                  </Field>
                  <Field label="Score %" hint="Average assessment score">
                    <FInput type="number" min={0} max={100} value={form.score} onChange={e=>set("score",+e.target.value)}/>
                    <Bar val={form.score} h={6}/>
                  </Field>
                  <Field label="Hours Completed"><FInput type="number" min={0} value={form.hours_done} onChange={e=>set("hours_done",+e.target.value)}/></Field>
                  <Field label="Hours Required"><FInput value={prog?.hours||"—"} disabled style={{background:"#f1f5f9",color:T.textMid}}/></Field>
                  <Field label="Academic Warning">
                    <FSelect value={form.academic_warning?"yes":"no"} onChange={e=>set("academic_warning",e.target.value==="yes")}><option value="no">No</option><option value="yes">Yes — CAP Active</option></FSelect>
                  </Field>
                  <Field label="Refund Estimate" hint="If withdrawn now">
                    <FInput value={pctDone + "% done, $" + refundAmt.toLocaleString() + " refund"} disabled style={{background:"#f1f5f9",color:T.textMid}} />
                  </Field>
                </div>
                {form.academic_warning&&<Callout type="warn"><strong>HELC:</strong> Academic warning requires a Corrective Action Plan (CAP) on file. Document must be uploaded and signed by Program Director.</Callout>}
              </div>
            );
          })()}

          {/* STATUS */}
          {tab==="status"&&<div style={{display:"flex",flexDirection:"column",gap:14}}>
            <Field label="Enrollment Status" required>
              <FSelect value={form.status} onChange={e=>{
                if(e.target.value==="Withdrawn"&&form.status!=="Withdrawn"){setWithdrawConfirm(true);}
                else{set("status",e.target.value);}
              }}>
                {["Active","Completed","Withdrawn","LOA"].map(s=><option key={s}>{s}</option>)}
              </FSelect>
            </Field>
            {withdrawConfirm&&<div style={{background:T.redBg,border:`1px solid ${T.redBd}`,borderRadius:8,padding:14}}>
              <div style={{fontWeight:800,fontSize:13,color:T.red,marginBottom:8}}>Confirm Withdrawal</div>
              <div style={{fontSize:12,color:T.text,marginBottom:8}}>
                Completed {pctDone}% of program. Refund eligible: <strong style={mono}>${refundAmt.toLocaleString()}</strong><br/>
                <span style={{fontSize:11,color:T.textSoft}}>Based on HELC refund policy: &lt;10%=100%, &lt;25%=75%, &lt;50%=50%, &lt;75%=25%, ≥75%=0%</span>
              </div>
              <div style={{display:"flex",gap:8}}>
                <Btn variant="danger" sm onClick={()=>{set("status","Withdrawn");setWithdrawConfirm(false);}}>Confirm Withdrawal</Btn>
                <Btn variant="secondary" sm onClick={()=>setWithdrawConfirm(false)}>Cancel</Btn>
              </div>
            </div>}
            {form.status==="Completed"&&<>
              <Field label="Completion Date"><FInput type="date" value={form.completion_date||""} onChange={e=>set("completion_date",e.target.value)}/></Field>
              <Field label="Certification Result"><FSelect value={form.cert_result||"Pending"} onChange={e=>set("cert_result",e.target.value)}><option>Pending</option><option>Pass</option><option>Fail</option></FSelect></Field>
              <Field label="Employer (if placed)"><FInput value={form.employer||""} onChange={e=>set("employer",e.target.value)}/></Field>
            </>}
            {form.status==="Withdrawn"&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              <Field label="Withdrawal Date" required hint="Starts 30-day refund clock"><FInput type="date" value={form.withdrawal_date||""} onChange={e=>set("withdrawal_date",e.target.value)}/></Field>
              <Field label="Withdrawal Reason" required><FSelect value={form.withdrawal_reason||""} onChange={e=>set("withdrawal_reason",e.target.value)}><option value="">Select…</option>{WITHDRAWAL_REASONS.map(r=><option key={r}>{r}</option>)}</FSelect></Field>
            </div>}
            {form.status==="LOA"&&<>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                <Field label="LOA Active"><FSelect value={form.loa?"yes":"no"} onChange={e=>set("loa",e.target.value==="yes")}><option value="yes">Yes</option><option value="no">No</option></FSelect></Field>
                <Field label="Expected Return Date" hint="Max 60 calendar days"><FInput type="date" value={form.loa_return||""} onChange={e=>set("loa_return",e.target.value)}/></Field>
              </div>
              <Callout type="warn"><strong>HELC:</strong> LOA requires written request + supporting documentation + estimated return date. Failure to return = administrative withdrawal.</Callout>
            </>}
          </div>}

          {/* DOCUMENTS TAB — V5 with upload */}
          {tab==="docs"&&<div>
            <Callout type="warn">
              <strong>HELC Sec 5:</strong> All required documents (*) must be on file within 72 hours of Day 1.
              Files are stored in the document vault and logged to the audit trail.
            </Callout>

            {/* Doc compliance summary bar */}
            <div style={{display:"flex",alignItems:"center",gap:12,marginTop:14,marginBottom:16,
              background:T.panelAlt,border:`1px solid ${T.border}`,borderRadius:8,padding:"11px 14px"}}>
              <div style={{flex:1}}>
                <div style={{fontSize:11,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".05em",marginBottom:4}}>Document Compliance</div>
                <Bar val={Math.round((docsCount/5)*100)} h={8}/>
              </div>
              <div style={{textAlign:"right"}}>
                <div style={{fontWeight:900,fontSize:20,...mono,color:docsCount<4?T.red:docsCount<5?T.amber:T.green}}>{docsCount}/5</div>
                <div style={{fontSize:10,color:T.textSoft}}>docs on file</div>
              </div>
            </div>

            <div style={{display:"flex",flexDirection:"column",gap:16}}>
              {DOC_TYPES.map(doc=>{
                const fileRef=form.doc_files[doc.key];
                const isOnFile=!!fileRef;
                return(
                  <div key={doc.key} style={{
                    border:`1px solid ${isOnFile?T.greenBd:doc.req?T.redBd:T.borderMid}`,
                    borderRadius:10,overflow:"hidden",
                    boxShadow:!isOnFile&&doc.req?"0 0 0 2px rgba(153,27,27,.08)":"none",
                  }}>
                    {/* Doc header */}
                    <div style={{
                      padding:"11px 14px",
                      background:isOnFile?T.greenBg:doc.req?T.redBg:T.panelAlt,
                      display:"flex",alignItems:"center",gap:10,
                    }}>
                      <span style={{fontSize:18}}>{doc.icon}</span>
                      <div style={{flex:1}}>
                        <div style={{fontSize:13,fontWeight:700,color:T.text}}>
                          {doc.label}{doc.req&&<span style={{color:T.red,marginLeft:4}}>*</span>}
                          <span style={{marginLeft:8,fontSize:10,fontWeight:700,
                            color:isOnFile?T.green:doc.req?T.red:T.textSoft,
                            background:isOnFile?T.greenBg:doc.req?T.redBg:T.panelAlt,
                            border:`1px solid ${isOnFile?T.greenBd:doc.req?T.redBd:T.borderMid}`,
                            borderRadius:4,padding:"1px 6px"}}>
                            {isOnFile?"✓ On File":"⚠ Missing"}
                          </span>
                        </div>
                        <div style={{fontSize:10,color:T.textSoft,marginTop:2}}>{doc.note}</div>
                        <div style={{fontSize:10,color:T.teal,marginTop:1}}>📋 {doc.helc}</div>
                      </div>
                    </div>
                    {/* Upload zone */}
                    <div style={{padding:"12px 14px",background:T.panel}}>
                      <DropZone
                        docType={doc}
                        currentFile={fileRef}
                        onUpload={(f)=>handleDocUpload(doc.key,f)}
                        onRemove={()=>handleDocRemove(doc.key)}
                        uploadedBy={uploadedBy}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Missing docs alert */}
            {missingReq.length>0&&<div style={{marginTop:16}}>
              <Callout type="danger">
                <strong>⚠ HELC Alert:</strong> {missingReq.length} required document{missingReq.length>1?"s":""} missing:&nbsp;
                {missingReq.map(d=>d.label).join(" · ")}. Upload required before OSSE audit.
              </Callout>
            </div>}
          </div>}

          {/* NOTES */}
          {tab==="notes"&&<div style={{display:"flex",flexDirection:"column",gap:14}}>
            <Field label="Staff Notes" hint="FERPA-protected. Visible to Admin and Program Director only.">
              <FTextarea rows={5} value={form.staff_notes||""} onChange={e=>set("staff_notes",e.target.value)}/>
            </Field>
            {changed&&<div style={{background:T.panelAlt,border:`1px solid ${T.border}`,borderRadius:8,padding:14}}>
              <div style={{fontSize:10,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em",marginBottom:8}}>
                Pending Changes ({Object.keys(dirty).length})
              </div>
              <div style={{display:"flex",flexDirection:"column",gap:4}}>
                {Object.entries(dirty).map(([k,{from,to}])=>(
                  <div key={k} style={{display:"flex",gap:8,alignItems:"baseline",fontSize:12,padding:"5px 0",borderBottom:`1px solid ${T.border}`}}>
                    <span style={{fontWeight:700,color:T.textMid,minWidth:140,...mono,fontSize:11}}>{k}</span>
                    <span style={{color:T.red,textDecoration:"line-through",flex:1,overflow:"hidden",textOverflow:"ellipsis"}}>{String(from)}</span>
                    <span style={{color:T.textSoft}}>→</span>
                    <span style={{color:T.green,fontWeight:700,flex:1,overflow:"hidden",textOverflow:"ellipsis"}}>{String(to)}</span>
                  </div>
                ))}
              </div>
            </div>}
            <div style={{background:T.panelAlt,border:`1px solid ${T.border}`,borderRadius:8,padding:14}}>
              <div style={{fontSize:10,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em",marginBottom:6}}>Edit History</div>
              <div style={{fontSize:12,color:T.textMid}}>
                <div>Total edits: <strong style={mono}>{participant.edit_count||0}</strong></div>
                {participant.last_edited_by&&<div style={{marginTop:3}}>Last edited by: <strong>{participant.last_edited_by}</strong> at {participant.last_edited_at}</div>}
              </div>
            </div>
          </div>}

          {/* SNAP / ITA TAB */}
          {tab==="snap"&&isSnap&&<div style={{display:"flex",flexDirection:"column",gap:16}}>
            <div style={{background:form.ita_verified?T.greenBg:T.redBg,border:`1px solid ${form.ita_verified?T.greenBd:T.redBd}`,borderRadius:8,padding:"11px 14px",display:"flex",gap:10,alignItems:"center"}}>
              <span style={{fontSize:20}}>{form.ita_verified?"✅":"⚠️"}</span>
              <div>
                <div style={{fontWeight:800,fontSize:13,color:form.ita_verified?T.green:T.red}}>ITA Status: {form.ita_verified?"Verified — Eligible to Count Toward Goal":"NOT Verified — Does Not Count Toward 150 Goal"}</div>
                <div style={{fontSize:11,color:T.textMid,marginTop:1}}>DOES SNAP E&T requirement · Verified through American Job Center / DOES portal</div>
              </div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
              <Field label="SNAP Track" required span={2}>
                <FSelect value={form.snap_track||""} onChange={e=>set("snap_track",e.target.value)}>
                  <option value="">Select track…</option>
                  {SNAP_TRACKS.map(t=><option key={t}>{t}</option>)}
                </FSelect>
              </Field>
              <Field label="Referral Source">
                <FSelect value={form.referral_source||""} onChange={e=>set("referral_source",e.target.value)}>
                  <option value="">Select…</option>
                  {["AJC / DOES","Community Partner Org","Direct Phone / Text","Info Session (CT-hosted)","Social Media / Digital","Peer / Word of Mouth","Other"].map(s=><option key={s}>{s}</option>)}
                </FSelect>
              </Field>
              <Field label="ITA Verified">
                <FSelect value={form.ita_verified?"yes":"no"} onChange={e=>{const v=e.target.value==="yes";set("ita_verified",v);set("snap_eligible",{...(form.snap_eligible||{}),ita_verified:v});}}>
                  <option value="no">No — Pending</option>
                  <option value="yes">Yes — Confirmed via DOES</option>
                </FSelect>
              </Field>
            </div>
            <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,overflow:"hidden"}}>
              <div style={{padding:"10px 16px",borderBottom:`1px solid ${T.border}`,background:T.navyAlt}}>
                <div style={{fontWeight:800,fontSize:12,color:"#fff"}}>SNAP E&T Eligibility Checklist — ALL required before enrollment counts</div>
              </div>
              <div style={{padding:14,display:"flex",flexDirection:"column",gap:8}}>
                {SNAP_ELIGIBILITY_CHECKLIST.map(item=>{
                  const checked=form.snap_eligible?.[item.key]||false;
                  return <div key={item.key} style={{display:"flex",alignItems:"center",gap:12,padding:"9px 12px",borderRadius:8,background:checked?T.greenBg:T.redBg,border:`1px solid ${checked?T.greenBd:T.redBd}`}}>
                    <input type="checkbox" checked={checked} onChange={e=>set("snap_eligible",{...(form.snap_eligible||{}),[item.key]:e.target.checked})} style={{width:16,height:16,cursor:"pointer"}}/>
                    <span style={{fontSize:12,fontWeight:600,color:checked?T.green:T.red,flex:1}}>{item.label}</span>
                    <span style={{fontSize:10,fontWeight:800,color:checked?T.green:T.red}}>{checked?"✓ Confirmed":"⚠ Required"}</span>
                  </div>;
                })}
              </div>
              {(()=>{
                const allChecked=SNAP_ELIGIBILITY_CHECKLIST.every(i=>form.snap_eligible?.[i.key]);
                return <div style={{padding:"9px 16px",fontSize:11,fontWeight:700,borderTop:`1px solid ${T.border}`,background:allChecked?T.greenBg:T.amberBg,color:allChecked?T.green:T.amber}}>
                  {allChecked?"✅ All eligibility criteria confirmed — participant counts toward the 150 goal":`⚠ ${SNAP_ELIGIBILITY_CHECKLIST.filter(i=>!form.snap_eligible?.[i.key]).length} item(s) incomplete — participant does NOT yet count toward the 150 goal`}
                </div>;
              })()}
            </div>
            <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,padding:14}}>
              <div style={{fontSize:10,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em",marginBottom:12}}>Transfer to HELC Program</div>
              <Callout type="info">If this participant moves to a HELC-approved program (Security+, Digital Lit, etc.), record the transfer here. They will be counted in HELC compliance from that point forward and removed from SNAP tracking.</Callout>
              {form.snap_transfer_to?<div style={{marginTop:10,background:T.blueFaint,border:`1px solid ${T.blueLight}`,borderRadius:8,padding:"10px 14px"}}>
                <div style={{fontWeight:700,fontSize:12,color:T.blue}}>↗ Transferred to: {PROGRAMS.find(p=>p.id===form.snap_transfer_to)?.name}</div>
                <div style={{fontSize:10,color:T.textSoft,marginTop:2}}>Transfer date: {form.snap_transfer_date}</div>
              </div>:<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginTop:10}}>
                <Field label="Transfer to HELC Program">
                  <FSelect value={form.snap_transfer_to||""} onChange={e=>set("snap_transfer_to",e.target.value?+e.target.value:null)}>
                    <option value="">No transfer</option>
                    {PROGRAMS.filter(p=>p.helc_licensed).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                  </FSelect>
                </Field>
                {form.snap_transfer_to&&<Field label="Transfer Date"><FInput type="date" value={form.snap_transfer_date||""} onChange={e=>set("snap_transfer_date",e.target.value)}/></Field>}
              </div>}
            </div>
            <Callout type="warn"><strong>DOES Reporting:</strong> Weekly enrollment progress reports submitted to Mr. White (DOES Monitor) every Friday. All 150 participants must have confirmed ITA verification before June 1, 2026. Non-HELC — do not include in HELC renewal metrics.</Callout>
          </div>}
        </div>
      </div>

      {/* Footer */}
      <div style={{position:"sticky",bottom:0,background:T.panel,borderTop:`1px solid ${T.border}`,padding:"12px 0",marginTop:20,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span style={{fontSize:11,color:changed?T.amber:T.textSoft,fontWeight:changed?700:400}}>
          {changed?`⚠ ${Object.keys(dirty).length} unsaved change(s)`:"No changes"}
        </span>
        <div style={{display:"flex",gap:8}}>
          <Btn variant="secondary" sm onClick={onClose}>Discard</Btn>
          <Btn variant="success" sm onClick={save} disabled={!changed}>Save Changes</Btn>
        </div>
      </div>
    </Drawer>
  );
};

// ─────────────────────────────────────────────
// ADD PARTICIPANT MODAL
// ─────────────────────────────────────────────
const AddParticipantModal=({onAdd,onClose,cohorts})=>{
  const [form,setForm]=useState({first:"",last:"",dob:"",email:"",phone:"",program_id:1,cohort_id:"",funding:"WIOA",dc:true,ward:"",veteran:false,race:"",prior_ed:"",enroll_date:new Date().toISOString().slice(0,10)});
  const prog=PROGRAMS.find(p=>p.id===form.program_id);
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  const submit=()=>{
    if(!form.first||!form.last)return alert("First and last name required.");
    const id=`CT-2026-${String(Math.floor(Math.random()*9000)+1000)}`;
    onAdd({...form,id,status:"Active",att:0,score:0,hours_req:prog?.hours||40,hours_done:0,tuition:prog?.tuition||0,paid:0,balance:prog?.tuition||0,payment_status:"Pending",academic_warning:false,loa:false,loa_return:null,withdrawal_date:null,withdrawal_reason:"",completion_date:null,cert_result:null,employer:null,govt_funded:form.funding==="WIOA"||form.funding==="DC WIC"||form.funding==="SNAP/ITA",hispanic:false,lang:"English",zip:"",gender:"",
      docs:{enrollment:false,id:false,ferpa:false,handbook:false,tabe:false},
      doc_files:{enrollment:null,id:null,ferpa:null,handbook:null,tabe:null},
      staff_notes:"",edit_count:0,last_edited_by:"",last_edited_at:""});
  };
  return <Mini title="Enroll New Participant" onClose={onClose} wide>
    <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
      <Field label="First Name" required><FInput value={form.first} onChange={e=>set("first",e.target.value)}/></Field>
      <Field label="Last Name" required><FInput value={form.last} onChange={e=>set("last",e.target.value)}/></Field>
      <Field label="Date of Birth"><FInput type="date" value={form.dob} onChange={e=>set("dob",e.target.value)}/></Field>
      <Field label="Email"><FInput type="email" value={form.email} onChange={e=>set("email",e.target.value)}/></Field>
      <Field label="Phone"><FInput value={form.phone} onChange={e=>set("phone",e.target.value)}/></Field>
      <Field label="Race / Ethnicity" hint="WIOA required"><FSelect value={form.race||""} onChange={e=>set("race",e.target.value)}><option value="">Select…</option>{RACES.map(r=><option key={r}>{r}</option>)}</FSelect></Field>
      <Field label="Program" required span={2}><FSelect value={form.program_id} onChange={e=>set("program_id",+e.target.value)}>{PROGRAMS.map(p=><option key={p.id} value={p.id}>{p.name} — {p.hours}h / ${p.tuition}</option>)}</FSelect></Field>
      <Field label="Cohort"><FSelect value={form.cohort_id||""} onChange={e=>set("cohort_id",+e.target.value)}><option value="">No cohort</option>{cohorts.filter(c=>c.prog===form.program_id).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</FSelect></Field>
      <Field label="Funding Source" required><FSelect value={form.funding} onChange={e=>set("funding",e.target.value)}>{["WIOA","DC WIC","SNAP/ITA","Employer","Self-Pay","Scholarship","Other"].map(f=><option key={f}>{f}</option>)}</FSelect></Field>
      <Field label="Enrollment Date" required><FInput type="date" value={form.enroll_date} onChange={e=>set("enroll_date",e.target.value)}/></Field>
      <Field label="DC Resident"><FSelect value={form.dc?"yes":"no"} onChange={e=>set("dc",e.target.value==="yes")}><option value="yes">Yes</option><option value="no">No</option></FSelect></Field>
      <Field label="DC Ward"><FInput type="number" min={1} max={8} value={form.ward||""} onChange={e=>set("ward",+e.target.value)}/></Field>
      <Field label="Veteran"><FSelect value={form.veteran?"yes":"no"} onChange={e=>set("veteran",e.target.value==="yes")}><option value="no">No</option><option value="yes">Yes</option></FSelect></Field>
    </div>
    <Callout type="warn" style={{marginTop:12}}>New participant will have 0/5 documents on file. Upload compliance docs in the Documents tab after enrollment.</Callout>
    <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:16}}>
      <Btn variant="secondary" sm onClick={onClose}>Cancel</Btn>
      <Btn variant="success" sm onClick={submit}>Enroll Participant</Btn>
    </div>
  </Mini>;
};

// ─────────────────────────────────────────────
// ATTENDANCE CORRECTION MODAL
// ─────────────────────────────────────────────
const CorrectionModal=({target,participants,onSubmit,onClose})=>{
  const [newStatus,setNewStatus]=useState("");
  const [reason,setReason]=useState("");
  const [notes,setNotes]=useState("");
  const [by,setBy]=useState(STAFF[0]);
  const p=participants.find(x=>x.id===target.pid);
  const submit=()=>{if(!newStatus||!reason)return;onSubmit({newStatus,reason,notes,by});};
  const sapImpact=(["P","T"].includes(target.currentStatus)&&["A","E"].includes(newStatus))||(["A","E"].includes(target.currentStatus)&&["P","T"].includes(newStatus));
  return <Mini title="Correct Attendance Record" onClose={onClose} wide>
    <div style={{background:T.panelAlt,border:`1px solid ${T.border}`,borderRadius:8,padding:"11px 14px",marginBottom:14}}>
      <div style={{fontWeight:700,fontSize:13,marginBottom:3}}>{p?.first} {p?.last} <span style={{...mono,fontSize:11,color:T.textSoft}}>({p?.id})</span></div>
      <div style={{fontSize:12,color:T.textMid}}>Session {target.session} · {target.date} · {target.topic}</div>
      <div style={{display:"flex",gap:8,alignItems:"center",marginTop:8}}>
        <span style={{fontSize:11,fontWeight:700,color:T.textMid}}>Current status:</span>
        <AttCell status={target.currentStatus} size={30}/>
        <span style={{fontSize:11,color:T.textSoft}}>{ATT_LABEL[target.currentStatus]}</span>
        {target.corrected&&<span style={{fontSize:10,color:T.orange,fontWeight:700,marginLeft:4}}>⚠ Previously corrected (original: {target.original})</span>}
      </div>
    </div>
    {sapImpact&&newStatus&&<Callout type="danger" style={{marginBottom:12}}><strong>SAP Impact:</strong> This correction changes the attendance count, which will affect SAP status for this participant. sp_check_satisfactory_progress will run automatically.</Callout>}
    <Callout type="warn"><strong>HELC:</strong> All attendance corrections are permanently logged with timestamp, correcting staff, and reason. This record cannot be deleted.</Callout>
    <div style={{marginTop:14,display:"flex",flexDirection:"column",gap:12}}>
      <Field label="New Status" required>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:6}}>
          {ATT_STATUS.map(s=>{const sc=statusColor(s);return <button key={s} onClick={()=>setNewStatus(s)} style={{padding:"12px 0",border:`2px solid ${newStatus===s?sc.fg:T.border}`,borderRadius:8,background:newStatus===s?sc.bg:"#fff",color:sc.fg,fontWeight:900,fontSize:16,cursor:"pointer",boxShadow:newStatus===s?`0 0 0 3px ${sc.bd}`:"none"}}>{s}<div style={{fontSize:9,fontWeight:600,color:newStatus===s?sc.fg:T.textSoft,marginTop:2}}>{ATT_LABEL[s]}</div></button>;})}
        </div>
      </Field>
      <Field label="Reason for Correction" required>
        <FSelect value={reason} onChange={e=>setReason(e.target.value)}><option value="">Select reason…</option>{CORRECTION_REASONS.map(r=><option key={r}>{r}</option>)}</FSelect>
      </Field>
      {reason==="Other — see notes"&&<Field label="Additional Notes" required><FInput value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Describe the correction reason in detail…"/></Field>}
      <Field label="Corrected By" required><FSelect value={by} onChange={e=>setBy(e.target.value)}>{STAFF.map(s=><option key={s}>{s}</option>)}</FSelect></Field>
      <div style={{display:"flex",justifyContent:"flex-end",gap:8,paddingTop:4}}>
        <Btn variant="secondary" sm onClick={onClose}>Cancel</Btn>
        <Btn variant="warn" sm onClick={submit} disabled={!newStatus||!reason}>Save Correction + Log Audit</Btn>
      </div>
    </div>
  </Mini>;
};


// ─────────────────────────────────────────────
// COHORT MANAGEMENT TAB
// ─────────────────────────────────────────────
const CohortManagementTab=({cohorts,setCohorts,participants,setParticipants,addAudit,onCreateCohort,onAddToCohort,onRemoveFromCohort,onUpdateCohortStatus})=>{
  const [view,setView]=useState("list");        // list | detail | create
  const [selectedId,setSelectedId]=useState(null);
  const [showCreate,setShowCreate]=useState(false);
  const [showAddPart,setShowAddPart]=useState(false);
  const [createForm,setCreateForm]=useState({name:"",prog:1,start:"",end:"",sessions:"",location:"",facilitator:"",capacity:"",delivery:"Hybrid",notes:""});
  const [addPartForm,setAddPartForm]=useState({pid:""});
  const [search,setSearch]=useState("");
  const [progFilter,setProgFilter]=useState("All");

  const setC=(k,v)=>setCreateForm(f=>({...f,[k]:v}));

  const selected=cohorts.find(c=>c.id===selectedId);
  const cohortParticipants=(cid)=>participants.filter(p=>p.cohort_id===cid);
  const unassigned=participants.filter(p=>!p.cohort_id||p.cohort_id==="");
  const availableForCohort=(cid)=>{
    const prog=cohorts.find(c=>c.id===cid)?.prog;
    return participants.filter(p=>p.program_id===prog&&(p.cohort_id===cid||!p.cohort_id)&&p.status==="Active");
  };

  const filtered=cohorts.filter(c=>{
    const q=search.toLowerCase();
    const ms=!q||c.name.toLowerCase().includes(q);
    const mp=progFilter==="All"||c.prog===+progFilter;
    return ms&&mp;
  });

  const createCohort=async ()=>{
    if(!createForm.name||!createForm.start) return alert("Name and start date required.");
    const id=Math.max(...cohorts.map(c=>c.id),0)+1;
    const newCohort={
      id,prog:+createForm.prog,name:createForm.name,
      start:createForm.start,end:createForm.end||null,
      sessions:+createForm.sessions||0,
      location:createForm.location||"",
      facilitator:createForm.facilitator||"",
      capacity:+createForm.capacity||null,
      delivery:createForm.delivery||"Hybrid",
      notes:createForm.notes||"",
      status:"Active",created_at:ts(),
    };
    const saved = await onCreateCohort?.(newCohort);
    setCreateForm({name:"",prog:1,start:"",end:"",sessions:"",location:"",facilitator:"",capacity:"",delivery:"Hybrid",notes:""});
    setShowCreate(false);
    setSelectedId(saved?.id??newCohort.id);
  };

  const addToCohort=async (cid,pid)=>{
    const p=participants.find(x=>x.id===pid);
    const cohort=cohorts.find(c=>c.id===cid);
    if(!p||!cohort) return;
    await onAddToCohort?.(cid,pid);
    setShowAddPart(false);
    setAddPartForm({pid:""});
  };

  const removeFromCohort=async (cid,pid)=>{
    await onRemoveFromCohort?.(cid,pid);
  };

  const updateCohortStatus=async (cid,status)=>{
    await onUpdateCohortStatus?.(cid,status);
  };

  const DELIVERY=["In-Person","Virtual","Hybrid"];

  // ── List View ──
  if(!selectedId) return(
    <div>
      {/* Toolbar */}
      <div style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap",marginBottom:14}}>
        <FInput placeholder="🔍 Search cohorts…" value={search} onChange={e=>setSearch(e.target.value)} style={{width:220,fontSize:12}}/>
        <FSelect value={progFilter} onChange={e=>setProgFilter(e.target.value)} style={{width:200,fontSize:12}}>
          <option value="All">All Programs</option>
          {PROGRAMS.map(p=><option key={p.id} value={p.id}>{p.short}</option>)}
        </FSelect>
        <div style={{flex:1}}/>
        <Btn sm onClick={()=>setShowCreate(true)}>+ Create Cohort</Btn>
      </div>

      {/* Cohort cards grid */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(320px,1fr))",gap:14}}>
        {filtered.map(cohort=>{
          const prog=PROGRAMS.find(p=>p.id===cohort.prog);
          const parts=cohortParticipants(cohort.id);
          const active_c=parts.filter(p=>p.status==="Active").length;
          const atRisk=parts.filter(p=>p.status==="Active"&&(p.att<80||p.score<70)).length;
          const avgAtt=parts.length>0?Math.round(parts.reduce((a,p)=>a+p.att,0)/parts.length):0;
          const capPct=cohort.capacity?Math.round((parts.length/cohort.capacity)*100):null;
          const statusColor={Active:{bg:T.greenBg,fg:T.green,bd:T.greenBd},Completed:{bg:T.blueLight,fg:T.blue,bd:"#93c5fd"},Closed:{bg:"#f1f5f9",fg:T.textMid,bd:T.border}}[cohort.status||"Active"]||{bg:T.greenBg,fg:T.green,bd:T.greenBd};

          return(
            <div key={cohort.id} onClick={()=>setSelectedId(cohort.id)}
              style={{background:T.panel,border:`1px solid ${atRisk>0?T.amberBd:T.border}`,borderRadius:12,
                padding:16,cursor:"pointer",transition:"box-shadow .15s",
                boxShadow:"0 1px 4px rgba(0,0,0,.06)"}}>
              {/* Card header */}
              <div style={{display:"flex",gap:8,alignItems:"flex-start",marginBottom:10}}>
                <div style={{flex:1}}>
                  <div style={{fontWeight:800,fontSize:13,marginBottom:3}}>{cohort.name}</div>
                  <div style={{fontSize:11,color:T.teal,fontWeight:700}}>{prog?.name}</div>
                </div>
                <span style={{fontSize:10,fontWeight:800,padding:"2px 8px",borderRadius:4,
                  background:statusColor.bg,color:statusColor.fg,border:`1px solid ${statusColor.bd}`,
                  flexShrink:0}}>{cohort.status||"Active"}</span>
              </div>
              {/* Meta row */}
              <div style={{display:"flex",gap:10,fontSize:11,color:T.textMid,flexWrap:"wrap",marginBottom:10}}>
                <span>📅 {cohort.start}</span>
                {cohort.end&&<span>→ {cohort.end}</span>}
                {cohort.sessions>0&&<span>📋 {cohort.sessions} sessions</span>}
                {cohort.delivery&&<span>🖥 {cohort.delivery}</span>}
              </div>
              {cohort.facilitator&&<div style={{fontSize:11,color:T.textMid,marginBottom:8}}>👤 {cohort.facilitator}</div>}
              {/* Stats */}
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:6,marginBottom:8}}>
                <div style={{background:T.panelAlt,borderRadius:6,padding:"7px 8px",textAlign:"center"}}>
                  <div style={{fontWeight:900,fontSize:16,...mono}}>{parts.length}</div>
                  <div style={{fontSize:9,color:T.textSoft,textTransform:"uppercase",fontWeight:700}}>Enrolled</div>
                </div>
                <div style={{background:T.panelAlt,borderRadius:6,padding:"7px 8px",textAlign:"center"}}>
                  <div style={{fontWeight:900,fontSize:16,...mono,color:avgAtt<80?T.red:T.green}}>{avgAtt}%</div>
                  <div style={{fontSize:9,color:T.textSoft,textTransform:"uppercase",fontWeight:700}}>Avg Att</div>
                </div>
                <div style={{background:atRisk>0?T.amberBg:T.panelAlt,borderRadius:6,padding:"7px 8px",textAlign:"center"}}>
                  <div style={{fontWeight:900,fontSize:16,...mono,color:atRisk>0?T.amber:T.textMid}}>{atRisk}</div>
                  <div style={{fontSize:9,color:T.textSoft,textTransform:"uppercase",fontWeight:700}}>At-Risk</div>
                </div>
              </div>
              {/* Capacity bar */}
              {cohort.capacity&&<div style={{marginTop:6}}>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:10,color:T.textSoft,marginBottom:3}}>
                  <span>Capacity</span><span style={mono}>{parts.length}/{cohort.capacity}</span>
                </div>
                <Bar val={capPct} h={5} noLabel/>
              </div>}
              <div style={{marginTop:10,fontSize:11,color:T.blue,fontWeight:700,textAlign:"right"}}>View Details →</div>
            </div>
          );
        })}
        {/* Empty state */}
        {filtered.length===0&&<div style={{gridColumn:"1/-1",padding:48,textAlign:"center",color:T.textSoft,fontSize:13}}>
          No cohorts found. <button onClick={()=>setShowCreate(true)} style={{background:"none",border:"none",color:T.blue,fontWeight:700,cursor:"pointer"}}>Create your first cohort →</button>
        </div>}
      </div>

      {/* Create cohort modal */}
      {showCreate&&<Mini title="Create New Cohort" onClose={()=>setShowCreate(false)} wide>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
          <Field label="Cohort Name" required span={2}>
            <FInput value={createForm.name} onChange={e=>setC("name",e.target.value)} placeholder="e.g. Security+ — Summer 2026"/>
          </Field>
          <Field label="Program" required>
            <FSelect value={createForm.prog} onChange={e=>setC("prog",+e.target.value)}>
              {PROGRAMS.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
            </FSelect>
          </Field>
          <Field label="Delivery Mode">
            <FSelect value={createForm.delivery} onChange={e=>setC("delivery",e.target.value)}>
              {DELIVERY.map(d=><option key={d}>{d}</option>)}
            </FSelect>
          </Field>
          <Field label="Start Date" required>
            <FInput type="date" value={createForm.start} onChange={e=>setC("start",e.target.value)}/>
          </Field>
          <Field label="End Date">
            <FInput type="date" value={createForm.end} onChange={e=>setC("end",e.target.value)}/>
          </Field>
          <Field label="Total Sessions" hint="Clock-hour sessions">
            <FInput type="number" min={1} value={createForm.sessions} onChange={e=>setC("sessions",e.target.value)} placeholder="e.g. 20"/>
          </Field>
          <Field label="Capacity (seats)">
            <FInput type="number" min={1} value={createForm.capacity} onChange={e=>setC("capacity",e.target.value)} placeholder="e.g. 15"/>
          </Field>
          <Field label="Lead Facilitator">
            <FSelect value={createForm.facilitator} onChange={e=>setC("facilitator",e.target.value)}>
              <option value="">Unassigned</option>
              {["Facilitator Leach","Facilitator Taylor","Facilitator Sukie","Dr. Wallace Henry","Dr. Monique Barr"].map(s=><option key={s}>{s}</option>)}
            </FSelect>
          </Field>
          <Field label="Location / Room">
            <FInput value={createForm.location} onChange={e=>setC("location",e.target.value)} placeholder="e.g. Room 204 / Zoom"/>
          </Field>
          <Field label="Notes" span={2}>
            <FTextarea rows={2} value={createForm.notes} onChange={e=>setC("notes",e.target.value)} placeholder="Optional cohort notes…"/>
          </Field>
        </div>
        <Callout type="info" style={{marginTop:12}}>Program clock hours: {PROGRAMS.find(p=>p.id===+createForm.prog)?.hours}h · Tuition: ${PROGRAMS.find(p=>p.id===+createForm.prog)?.tuition?.toLocaleString()}</Callout>
        <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:16}}>
          <Btn variant="secondary" sm onClick={()=>setShowCreate(false)}>Cancel</Btn>
          <Btn variant="success" sm onClick={createCohort}>Create Cohort</Btn>
        </div>
      </Mini>}
    </div>
  );

  // ── Detail View ──
  const prog=PROGRAMS.find(p=>p.id===selected?.prog);
  const parts=cohortParticipants(selected?.id);
  const available=participants.filter(p=>p.program_id===selected?.prog&&!p.cohort_id&&p.status==="Active");
  const atRiskParts=parts.filter(p=>p.status==="Active"&&(p.att<80||p.score<70));
  const avgAtt=parts.length>0?Math.round(parts.reduce((a,p)=>a+p.att,0)/parts.length):0;
  const avgScore=parts.length>0?Math.round(parts.reduce((a,p)=>a+p.score,0)/parts.length):0;
  const statusC={Active:{bg:T.greenBg,fg:T.green,bd:T.greenBd},Completed:{bg:T.blueLight,fg:T.blue,bd:"#93c5fd"},Closed:{bg:"#f1f5f9",fg:T.textMid,bd:T.border}}[selected?.status||"Active"]||{};

  return(
    <div>
      {/* Back button */}
      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:16}}>
        <button onClick={()=>setSelectedId(null)} style={{background:"none",border:"none",color:T.blue,fontWeight:700,cursor:"pointer",fontSize:13,display:"flex",alignItems:"center",gap:4}}>← All Cohorts</button>
        <span style={{color:T.textSoft}}>/</span>
        <span style={{fontWeight:700,fontSize:13}}>{selected?.name}</span>
      </div>

      {/* Cohort header card */}
      <div style={{background:T.navyAlt,borderRadius:12,padding:"18px 22px",color:"#fff",marginBottom:16}}>
        <div style={{display:"flex",gap:16,alignItems:"flex-start",flexWrap:"wrap"}}>
          <div style={{flex:1}}>
            <div style={{display:"flex",gap:8,alignItems:"center",marginBottom:4}}>
              <span style={{fontWeight:900,fontSize:16}}>{selected?.name}</span>
              <span style={{fontSize:10,fontWeight:800,padding:"2px 8px",borderRadius:4,
                background:"rgba(255,255,255,.15)",color:"rgba(255,255,255,.85)"}}>{selected?.status||"Active"}</span>
            </div>
            <div style={{fontSize:12,color:"rgba(255,255,255,.7)",marginBottom:8}}>{prog?.name} · {prog?.hours}h · ${prog?.tuition?.toLocaleString()} tuition</div>
            <div style={{display:"flex",gap:14,fontSize:11,color:"rgba(255,255,255,.65)",flexWrap:"wrap"}}>
              {selected?.start&&<span>📅 Starts {selected.start}</span>}
              {selected?.end&&<span>→ Ends {selected.end}</span>}
              {selected?.sessions>0&&<span>📋 {selected.sessions} sessions</span>}
              {selected?.delivery&&<span>🖥 {selected.delivery}</span>}
              {selected?.location&&<span>📍 {selected.location}</span>}
              {selected?.facilitator&&<span>👤 {selected.facilitator}</span>}
            </div>
          </div>
          {/* Quick status change */}
          <div style={{display:"flex",flexDirection:"column",gap:6,flexShrink:0}}>
            {["Active","Completed","Closed"].map(s=>(
              <button key={s} onClick={()=>updateCohortStatus(selected.id,s)} style={{
                background:(selected?.status||"Active")===s?"rgba(255,255,255,.25)":"rgba(255,255,255,.08)",
                border:"1px solid rgba(255,255,255,.2)",borderRadius:6,
                color:"#fff",fontSize:11,fontWeight:700,padding:"4px 12px",cursor:"pointer"
              }}>{s}</button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI strip */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))",gap:10,marginBottom:16}}>
        <Kpi label="Enrolled" val={parts.length} color={T.teal}/>
        <Kpi label="Active" val={parts.filter(p=>p.status==="Active").length} color={T.blue}/>
        <Kpi label="Completed" val={parts.filter(p=>p.status==="Completed").length} color={T.green}/>
        <Kpi label="At-Risk SAP" val={atRiskParts.length} alert={atRiskParts.length>0}/>
        <Kpi label="Avg Attendance" val={`${avgAtt}%`} color={avgAtt>=80?T.green:T.red} alert={avgAtt<80}/>
        <Kpi label="Avg Score" val={`${avgScore}%`} color={avgScore>=70?T.green:T.red} alert={avgScore<70}/>
        {selected?.capacity&&<Kpi label="Capacity" val={`${parts.length}/${selected.capacity}`} color={T.teal}/>}
      </div>

      {/* At-risk banner */}
      {atRiskParts.length>0&&<div style={{background:T.redBg,border:`1px solid ${T.redBd}`,borderRadius:8,padding:"10px 14px",marginBottom:12,display:"flex",gap:8,flexWrap:"wrap",alignItems:"center"}}>
        <span style={{fontWeight:800,fontSize:12,color:T.red}}>⚠ {atRiskParts.length} Below SAP Threshold</span>
        {atRiskParts.map(p=><span key={p.id} style={{background:"#fff",border:`1px solid ${T.redBd}`,borderRadius:5,padding:"2px 8px",fontSize:11,fontWeight:700,color:T.red}}>{p.first} {p.last} — Att:{p.att}% Score:{p.score}%</span>)}
      </div>}

      {/* Participant list */}
      <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,overflow:"hidden",marginBottom:14}}>
        <div style={{padding:"12px 16px",borderBottom:`1px solid ${T.border}`,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <div style={{fontWeight:800,fontSize:13}}>👥 Enrolled Participants ({parts.length})</div>
          <Btn sm onClick={()=>setShowAddPart(true)} disabled={available.length===0}>+ Add Participant</Btn>
        </div>
        {parts.length>0?(
          <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
            <thead>
              <tr style={{background:"#f8fafc",borderBottom:`1px solid ${T.border}`}}>
                {["ID","Name","Status","Att %","Score","SAP","Docs",""].map(h=>(
                  <th key={h} style={{padding:"7px 12px",textAlign:"left",fontSize:9,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em"}}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {parts.map((p,i)=>{
                const sap=sapCheck(p.att,p.score);
                const docs=Object.values(p.docs).filter(Boolean).length;
                return(
                  <tr key={p.id} style={{borderBottom:`1px solid ${T.border}`,background:(!sap&&p.status==="Active")?T.rowRisk:i%2===0?T.panel:T.rowHover}}>
                    <td style={{padding:"8px 12px"}}><span style={{...mono,fontSize:11,color:T.blue,fontWeight:700}}>{p.id}</span></td>
                    <td style={{padding:"8px 12px"}}><div style={{fontWeight:700}}>{p.first} {p.last}</div><div style={{fontSize:10,color:T.textSoft}}>{p.email}</div></td>
                    <td style={{padding:"8px 12px"}}><Badge s={p.status}/></td>
                    <td style={{padding:"8px 12px"}}><span style={{fontWeight:800,...mono,color:p.att<80?T.red:T.green}}>{p.att}%</span></td>
                    <td style={{padding:"8px 12px"}}><span style={{fontWeight:800,...mono,color:p.score<70?T.red:T.green}}>{p.score}%</span></td>
                    <td style={{padding:"8px 12px"}}><span style={{background:sap?T.greenBg:T.redBg,color:sap?T.green:T.red,border:`1px solid ${sap?T.greenBd:T.redBd}`,borderRadius:4,padding:"2px 7px",fontSize:10,fontWeight:800}}>{sap?"SAP ✓":"SAP ✗"}</span></td>
                    <td style={{padding:"8px 12px"}}><span style={{fontWeight:700,...mono,fontSize:12,color:docs<5?T.amber:T.green}}>{docs}/5</span></td>
                    <td style={{padding:"8px 12px"}}>
                      <button onClick={()=>removeFromCohort(selected.id,p.id)} style={{background:T.redBg,border:`1px solid ${T.redBd}`,borderRadius:5,color:T.red,cursor:"pointer",fontSize:10,fontWeight:700,padding:"3px 8px"}}>Remove</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ):(
          <div style={{padding:32,textAlign:"center",color:T.textSoft,fontSize:13}}>
            No participants enrolled in this cohort yet.
            {available.length>0&&<span> <button onClick={()=>setShowAddPart(true)} style={{background:"none",border:"none",color:T.blue,fontWeight:700,cursor:"pointer"}}>Add participants →</button></span>}
          </div>
        )}
      </div>

      {/* Available participants panel */}
      {available.length>0&&<div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,overflow:"hidden"}}>
        <div style={{padding:"12px 16px",borderBottom:`1px solid ${T.border}`,fontWeight:800,fontSize:13,color:T.textMid}}>
          🔵 Active {prog?.short} Participants Without a Cohort ({available.length})
        </div>
        <div style={{padding:"10px 14px",display:"flex",gap:8,flexWrap:"wrap"}}>
          {available.map(p=>(
            <div key={p.id} style={{background:T.panelAlt,border:`1px solid ${T.border}`,borderRadius:8,padding:"8px 12px",display:"flex",gap:10,alignItems:"center"}}>
              <div>
                <div style={{fontWeight:700,fontSize:12}}>{p.first} {p.last}</div>
                <div style={{fontSize:10,color:T.textSoft,...mono}}>{p.id}</div>
              </div>
              <button onClick={()=>addToCohort(selected.id,p.id)} style={{background:T.blue,border:"none",borderRadius:5,color:"#fff",cursor:"pointer",fontSize:10,fontWeight:700,padding:"4px 10px",flexShrink:0}}>Add →</button>
            </div>
          ))}
        </div>
      </div>}

      {/* Add participant modal */}
      {showAddPart&&<Mini title={`Add Participant to ${selected?.name}`} onClose={()=>setShowAddPart(false)}>
        <div style={{marginBottom:12}}>
          <Callout type="info">Only Active participants enrolled in <strong>{prog?.name}</strong> without an assigned cohort are shown.</Callout>
        </div>
        {available.length>0?(
          <>
            <Field label="Select Participant" required>
              <FSelect value={addPartForm.pid} onChange={e=>setAddPartForm({pid:e.target.value})}>
                <option value="">Choose…</option>
                {available.map(p=><option key={p.id} value={p.id}>{p.first} {p.last} — {p.id}</option>)}
              </FSelect>
            </Field>
            <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:14}}>
              <Btn variant="secondary" sm onClick={()=>setShowAddPart(false)}>Cancel</Btn>
              <Btn sm onClick={()=>addToCohort(selected.id,addPartForm.pid)} disabled={!addPartForm.pid}>Add to Cohort</Btn>
            </div>
          </>
        ):(
          <div style={{padding:"20px 0",textAlign:"center",color:T.textSoft,fontSize:13}}>
            No eligible unassigned participants for this program.
          </div>
        )}
      </Mini>}
    </div>
  );
};

// ─────────────────────────────────────────────
// PARTICIPANTS TAB
// ─────────────────────────────────────────────
const ParticipantsTab=({participants,onEdit,onAdd,addAudit,cohorts})=>{
  const [search,setSearch]=useState("");
  const [statusF,setStatusF]=useState("All");
  const [progF,setProgF]=useState("All");
  const [riskOnly,setRiskOnly]=useState(false);
  const [docFilter,setDocFilter]=useState("All");

  const filtered=useMemo(()=>participants.filter(p=>{
    const q=search.toLowerCase();
    const ms=!q||`${p.first} ${p.last} ${p.id} ${p.email}`.toLowerCase().includes(q);
    const mSt=statusF==="All"||p.status===statusF;
    const mPr=progF==="All"||p.program_id===+progF;
    const mRk=!riskOnly||(p.att<80||p.score<70);
    const docsOk=Object.values(p.docs).filter(Boolean).length;
    const mDoc=docFilter==="All"||(docFilter==="complete"&&docsOk>=5)||(docFilter==="missing"&&docsOk<5)||(docFilter==="missing_req"&&DOC_TYPES.filter(d=>d.req&&!p.docs[d.key]).length>0);
    return ms&&mSt&&mPr&&mRk&&mDoc;
  }),[participants,search,statusF,progF,riskOnly,docFilter]);

  const atRisk=participants.filter(p=>p.status==="Active"&&(p.att<80||p.score<70));
  const missingDocs=participants.filter(p=>DOC_TYPES.filter(d=>d.req&&!p.docs[d.key]).length>0);

  return <div>
    {atRisk.length>0&&<div style={{background:T.redBg,border:`1px solid ${T.redBd}`,borderRadius:8,padding:"10px 14px",marginBottom:8,display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>
      <span style={{fontWeight:800,fontSize:12,color:T.red}}>⚠ {atRisk.length} Active Participant{atRisk.length>1?"s":""} Below SAP Threshold</span>
      {atRisk.map(p=><span key={p.id} onClick={()=>onEdit(p)} style={{background:"#fff",border:`1px solid ${T.redBd}`,borderRadius:6,padding:"3px 8px",fontSize:11,fontWeight:700,cursor:"pointer",color:T.red}}>{p.first} {p.last} — Att:{p.att}% Score:{p.score}%</span>)}
    </div>}
    {missingDocs.length>0&&<div style={{background:T.amberBg,border:`1px solid ${T.amberBd}`,borderRadius:8,padding:"10px 14px",marginBottom:12,display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>
      <span style={{fontWeight:800,fontSize:12,color:T.amber}}>📁 {missingDocs.length} Participant{missingDocs.length>1?"s":""} with Missing Required Docs</span>
      {missingDocs.map(p=>{const missing=DOC_TYPES.filter(d=>d.req&&!p.docs[d.key]);return <span key={p.id} onClick={()=>onEdit(p)} style={{background:"#fff",border:`1px solid ${T.amberBd}`,borderRadius:6,padding:"3px 8px",fontSize:11,fontWeight:700,cursor:"pointer",color:T.amber}}>{p.first} {p.last} — {missing.map(d=>d.icon).join("")}</span>;})}
    </div>}

    <div style={{display:"flex",gap:8,flexWrap:"wrap",alignItems:"center",marginBottom:12}}>
      <FInput placeholder="🔍  Search name, ID, email…" value={search} onChange={e=>setSearch(e.target.value)} style={{width:220,fontSize:12}}/>
      <FSelect value={statusF} onChange={e=>setStatusF(e.target.value)} style={{width:130,fontSize:12}}><option>All</option><option>Active</option><option>Completed</option><option>Withdrawn</option><option>LOA</option></FSelect>
      <FSelect value={progF} onChange={e=>setProgF(e.target.value)} style={{width:180,fontSize:12}}><option value="All">All Programs</option>{PROGRAMS.map(p=><option key={p.id} value={p.id}>{p.short}</option>)}</FSelect>
      <FSelect value={docFilter} onChange={e=>setDocFilter(e.target.value)} style={{width:160,fontSize:12}}>
        <option value="All">All Doc Status</option>
        <option value="complete">✓ Docs Complete</option>
        <option value="missing">⚠ Any Missing</option>
        <option value="missing_req">🔴 Required Missing</option>
      </FSelect>
      <button onClick={()=>setRiskOnly(!riskOnly)} style={{padding:"5px 10px",borderRadius:6,border:`1px solid ${riskOnly?T.red:T.borderMid}`,background:riskOnly?T.redBg:"#fff",color:riskOnly?T.red:T.textMid,fontSize:11,fontWeight:700,cursor:"pointer"}}>⚠ At-Risk</button>
      {(search||statusF!=="All"||progF!=="All"||riskOnly||docFilter!=="All")&&<span style={{fontSize:11,color:T.textSoft}}>{filtered.length} / {participants.length}</span>}
      <div style={{flex:1}}/>
      <Btn sm onClick={onAdd}>+ Enroll Participant</Btn>
    </div>

    <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,overflow:"hidden"}}>
      <div style={{overflowX:"auto"}}>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:12,minWidth:1000}}>
          <thead>
            <tr style={{background:"#f8fafc",borderBottom:`1px solid ${T.border}`}}>
              {["ID","Name","Program","Status","Att %","Score","SAP","Funding","Balance","Documents","Edits",""].map(h=>(
                <th key={h} style={{padding:"8px 10px",textAlign:"left",fontSize:9,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em",whiteSpace:"nowrap"}}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((p,i)=>{
              const sap=sapCheck(p.att,p.score);
              const prog=PROGRAMS.find(x=>x.id===p.program_id);
              const docsOk=Object.values(p.docs).filter(Boolean).length;
              const reqMissing=DOC_TYPES.filter(d=>d.req&&!p.docs[d.key]).length;
              const risk=!sap&&p.status==="Active"&&isHelcProgram(p.program_id);
              return <tr key={p.id} style={{borderBottom:`1px solid ${T.border}`,background:risk?T.rowRisk:i%2===0?T.panel:T.rowHover}}>
                <td style={{padding:"9px 10px"}}><span style={{...mono,fontSize:11,color:T.blue,fontWeight:700}}>{p.id}</span></td>
                <td style={{padding:"9px 10px"}}><div style={{fontWeight:700,fontSize:13}}>{p.first} {p.last}</div><div style={{fontSize:10,color:T.textSoft}}>{p.email}</div></td>
                <td style={{padding:"9px 10px"}}>
                  <div style={{fontSize:12}}>{prog?.short||"—"}</div>
                  <div style={{fontSize:10,color:T.textSoft}}>{cohorts.find(c=>c.id===p.cohort_id)?.name?.split("—")[0]?.trim()||"No cohort"}</div>
                  <div style={{display:"flex",gap:4,flexWrap:"wrap",marginTop:2}}>
                    {isSnapProgram(p.program_id)&&<span style={{display:"inline-block",background:"#dcfce7",color:"#166534",border:"1px solid #86efac",borderRadius:3,padding:"1px 5px",fontSize:9,fontWeight:800}}>🥗 SNAP</span>}
                    {isSnapProgram(p.program_id)&&!p.ita_verified&&<span style={{display:"inline-block",background:"#fee2e2",color:"#991b1b",border:"1px solid #fca5a5",borderRadius:3,padding:"1px 5px",fontSize:9,fontWeight:800}}>ITA ⚠</span>}
                  </div>
                </td>
                <td style={{padding:"9px 10px"}}><Badge s={p.status}/></td>
                <td style={{padding:"9px 10px",minWidth:80}}><div style={{fontWeight:800,...mono,fontSize:12,color:p.att<80?T.red:T.green}}>{p.att}%</div><Bar val={p.att} h={3} noLabel/></td>
                <td style={{padding:"9px 10px",minWidth:80}}><div style={{fontWeight:800,...mono,fontSize:12,color:p.score<70?T.red:T.green}}>{p.score}%</div><Bar val={p.score} h={3} noLabel/></td>
                <td style={{padding:"9px 10px"}}><span style={{background:sap?T.greenBg:T.redBg,color:sap?T.green:T.red,border:`1px solid ${sap?T.greenBd:T.redBd}`,borderRadius:4,padding:"2px 7px",fontSize:10,fontWeight:800}}>{sap?"SAP ✓":"SAP ✗"}</span></td>
                <td style={{padding:"9px 10px"}}><div style={{fontSize:12}}>{p.funding}</div>{p.govt_funded&&<div style={{fontSize:9,color:T.teal,fontWeight:700}}>GOVT</div>}</td>
                <td style={{padding:"9px 10px"}}><span style={{...mono,fontWeight:800,fontSize:12,color:p.balance>0?T.red:T.green}}>${p.balance.toLocaleString()}</span></td>
                <td style={{padding:"9px 10px"}}>
                  <div style={{display:"flex",alignItems:"center",gap:4}}>
                    <span style={{fontWeight:700,fontSize:12,color:docsOk<4?T.red:docsOk<5?T.amber:T.green,...mono}}>{docsOk}/5</span>
                    {reqMissing>0&&<span style={{fontSize:9,fontWeight:800,color:T.red,background:T.redBg,border:`1px solid ${T.redBd}`,borderRadius:3,padding:"1px 4px"}}>REQ</span>}
                  </div>
                  <div style={{display:"flex",gap:2,marginTop:3}}>
                    {DOC_TYPES.map(d=><span key={d.key} title={d.label} style={{fontSize:11,opacity:p.docs[d.key]?1:.25,filter:p.docs[d.key]?"none":"grayscale(1)"}}>{d.icon}</span>)}
                  </div>
                </td>
                <td style={{padding:"9px 10px"}}>{p.edit_count>0&&<span style={{...mono,fontSize:10,color:T.textSoft}}>{p.edit_count}</span>}</td>
                <td style={{padding:"9px 10px"}}><Btn sm variant="ghost" onClick={()=>onEdit(p)}>✎ Edit</Btn></td>
              </tr>;
            })}
          </tbody>
        </table>
        {filtered.length===0&&<div style={{padding:40,textAlign:"center",color:T.textSoft,fontSize:13}}>No participants match filters</div>}
      </div>
    </div>
  </div>;
};

// ─────────────────────────────────────────────
// ATTENDANCE TAB
// ─────────────────────────────────────────────
const AttendanceTab=({attendance,participants,onUpdate,addAudit,cohorts})=>{
  const [cohort,setCohort]=useState("2");
  const [viewMode,setViewMode]=useState("sessions");
  const [expanded,setExpanded]=useState(null);
  const [corrTarget,setCorrTarget]=useState(null);
  const [dateFilter,setDateFilter]=useState("");
  const sessions=useMemo(()=>Object.entries(attendance).filter(([k])=>k.startsWith(`${cohort}_`)).sort(([a],[b])=>+a.split("_")[1]-+b.split("_")[1]),[attendance,cohort]);
  const filteredSessions=dateFilter?sessions.filter(([,s])=>s.date===dateFilter):sessions;
  const cohortParts=participants.filter(p=>p.cohort_id===+cohort);
  const attStats=(pid)=>{
    const rows=sessions.map(([,s])=>s.rows[pid]).filter(Boolean);
    const total=rows.length;
    const present=rows.filter(r=>r.status==="P"||r.status==="T").length;
    const absent=rows.filter(r=>r.status==="A").length;
    const excused=rows.filter(r=>r.status==="E").length;
    const tardy=rows.filter(r=>r.status==="T").length;
    const corrections=rows.filter(r=>r.corrected).length;
    const rate=total>0?Math.round((present/total)*1000)/10:0;
    return {total,present,absent,excused,tardy,corrections,rate};
  };
  const submitCorrection=({newStatus,reason,notes,by})=>{
    const {sessionKey,pid,currentStatus}=corrTarget;
    const session=attendance[sessionKey];
    const prev=session.rows[pid];
    onUpdate(sessionKey,pid,{status:newStatus,original:prev.corrected?prev.original:currentStatus,corrected:true,corr_reason:reason+(notes?` — ${notes}`:""),corr_by:by,corr_ts:ts()});
    addAudit("ATT_CORRECTION","attendance_records",`${sessionKey}/${pid}`,`${pid} Session ${session.session} (${session.date}): ${currentStatus}→${newStatus}. Reason: ${reason}. By: ${by}`,by,false);
    setCorrTarget(null);
  };
  return <div>
    <div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap",marginBottom:14}}>
      <div><label style={{fontSize:10,fontWeight:700,color:T.textSoft,display:"block",marginBottom:3,textTransform:"uppercase",letterSpacing:".05em"}}>Cohort</label>
        <FSelect value={cohort} onChange={e=>setCohort(e.target.value)} style={{width:230,fontSize:12}}>{(cohorts||[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</FSelect></div>
      <div><label style={{fontSize:10,fontWeight:700,color:T.textSoft,display:"block",marginBottom:3,textTransform:"uppercase",letterSpacing:".05em"}}>Filter Date</label>
        <div style={{display:"flex",gap:4}}><FInput type="date" value={dateFilter} onChange={e=>setDateFilter(e.target.value)} style={{width:155,fontSize:12}}/>{dateFilter&&<Btn sm variant="secondary" onClick={()=>setDateFilter("")}>✕</Btn>}</div></div>
      <div style={{flex:1}}/><div style={{alignSelf:"flex-end"}}><TabBar tabs={[{id:"sessions",label:"Sessions"},{id:"matrix",label:"Matrix"}]} active={viewMode} onChange={setViewMode}/></div>
    </div>
    <div style={{display:"flex",gap:12,marginBottom:12,padding:"7px 12px",background:T.panelAlt,borderRadius:8,border:`1px solid ${T.border}`,flexWrap:"wrap"}}>
      <span style={{fontSize:10,fontWeight:800,color:T.textSoft,alignSelf:"center"}}>LEGEND</span>
      {ATT_STATUS.map(s=>{const c=statusColor(s);return <span key={s} style={{display:"flex",alignItems:"center",gap:5,fontSize:11}}><span style={{width:22,height:22,borderRadius:4,background:c.bg,border:`2px solid ${c.bd}`,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:900,color:c.fg,fontSize:10}}>{s}</span><span style={{color:T.textMid}}>{ATT_LABEL[s]}</span></span>;})}
      <span style={{display:"flex",alignItems:"center",gap:5,fontSize:11}}><span style={{width:22,height:22,borderRadius:4,background:T.orangeBg,border:`2px solid ${T.orangeBd}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:8,color:T.orange,fontWeight:700}}>●</span><span style={{color:T.textMid}}>Corrected (audit trail)</span></span>
      <span style={{fontSize:10,color:T.textSoft,alignSelf:"center",marginLeft:"auto"}}>Click any status cell to correct</span>
    </div>
    {viewMode==="sessions"&&<div style={{display:"flex",flexDirection:"column",gap:8}}>
      {filteredSessions.length===0&&<div style={{padding:40,textAlign:"center",color:T.textSoft,fontSize:13}}>No sessions{dateFilter?` on ${dateFilter}`:""} for this cohort</div>}
      {filteredSessions.map(([key,session])=>{
        const isOpen=expanded===key;
        const pids=session.pids||Object.keys(session.rows||{});
        const corrections=pids.filter(pid=>session.rows[pid]?.corrected).length;
        const presentCount=pids.filter(pid=>["P","T"].includes(session.rows[pid]?.status)).length;
        return <div key={key} style={{background:T.panel,border:`1px solid ${corrections>0?T.orangeBd:T.border}`,borderRadius:10,overflow:"hidden"}}>
          <div onClick={()=>setExpanded(isOpen?null:key)} style={{padding:"10px 14px",display:"flex",gap:10,alignItems:"center",cursor:"pointer",background:isOpen?"#f8fafc":T.panel,borderBottom:isOpen?`1px solid ${T.border}`:undefined}}>
            <div style={{width:36,height:36,borderRadius:8,background:T.navy,color:"#fff",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",flexShrink:0}}><span style={{fontSize:9,fontWeight:700,lineHeight:1,opacity:.7}}>S</span><span style={{fontSize:14,fontWeight:900,lineHeight:1,...mono}}>{session.session}</span></div>
            <div style={{flex:1}}><div style={{fontWeight:700,fontSize:13,color:T.text}}>{session.date} — {session.topic}</div><div style={{fontSize:11,color:T.textSoft,marginTop:1}}>{presentCount}/{pids.length} present{corrections>0&&<span style={{marginLeft:8,color:T.orange,fontWeight:700}}>· {corrections} correction(s)</span>}</div></div>
            <div style={{display:"flex",gap:3}}>{pids.map(pid=>{const row=session.rows[pid];if(!row)return null;return <AttCell key={pid} status={row.status} corrected={row.corrected} size={26}/>;})}</div>
            <span style={{color:T.textSoft,fontSize:12}}>{isOpen?"▲":"▼"}</span>
          </div>
          {isOpen&&<div style={{padding:"4px 14px 14px"}}>{pids.map(pid=>{const row=session.rows[pid];const p=participants.find(x=>x.id===pid);if(!row)return null;return <div key={pid} style={{display:"flex",gap:10,alignItems:"center",padding:"10px 0",borderBottom:`1px solid ${T.border}`}}><div style={{flex:1}}><div style={{fontWeight:700,fontSize:13}}>{p?.first} {p?.last}</div><div style={{fontSize:10,color:T.textSoft,...mono}}>{p?.id}</div>{row.corrected&&<div style={{fontSize:10,color:T.orange,marginTop:2}}>✎ Corrected {row.corr_ts} by {row.corr_by}: {row.corr_reason} (was: {row.original})</div>}</div><AttCell status={row.status} corrected={row.corrected} size={34}/><Btn sm variant="ghost" onClick={()=>setCorrTarget({sessionKey:key,pid,currentStatus:row.status,corrected:row.corrected,original:row.original,session:session.session,date:session.date,topic:session.topic})}>✎ Correct</Btn></div>;})}</div>}
        </div>;
      })}
    </div>}
    {viewMode==="matrix"&&<div style={{overflowX:"auto"}}>
      {cohortParts.length===0?<div style={{padding:40,textAlign:"center",color:T.textSoft}}>No participants in this cohort</div>:<table style={{borderCollapse:"collapse",fontSize:12,minWidth:600}}>
        <thead><tr style={{background:"#f8fafc"}}><th style={{padding:"8px 12px",textAlign:"left",fontWeight:700,color:T.textSoft,position:"sticky",left:0,background:"#f8fafc",zIndex:1,minWidth:160,fontSize:10,textTransform:"uppercase",letterSpacing:".05em"}}>Participant</th><th style={{padding:"8px 8px",textAlign:"center",fontWeight:700,color:T.textSoft,minWidth:55,fontSize:10}}>Rate</th>{filteredSessions.map(([k,s])=><th key={k} style={{padding:"5px 6px",textAlign:"center",fontWeight:700,color:T.textSoft,minWidth:34,fontSize:9}}>S{s.session}<br/><span style={{fontWeight:400,...mono,fontSize:8}}>{s.date.slice(5)}</span></th>)}</tr></thead>
        <tbody>{cohortParts.map(p=>{const stats=attStats(p.id);return <tr key={p.id} style={{borderBottom:`1px solid ${T.border}`,background:stats.rate<80?T.rowRisk:T.panel}}><td style={{padding:"8px 12px",position:"sticky",left:0,zIndex:1,background:stats.rate<80?T.rowRisk:T.panel,borderRight:`1px solid ${T.border}`}}><div style={{fontWeight:700,fontSize:12}}>{p.first} {p.last}</div><div style={{fontSize:10,color:T.textSoft,...mono}}>{p.id}</div></td><td style={{padding:"8px 4px",textAlign:"center"}}><div style={{fontWeight:800,...mono,fontSize:12,color:stats.rate>=80?T.green:T.red}}>{stats.rate}%</div>{stats.corrections>0&&<div style={{fontSize:9,color:T.orange}}>✎{stats.corrections}</div>}</td>{filteredSessions.map(([k,s])=>{const row=s.rows[p.id];if(!row)return <td key={k} style={{padding:3,textAlign:"center"}}><span style={{color:T.textSoft,fontSize:9}}>—</span></td>;return <td key={k} style={{padding:3,textAlign:"center"}}><div onClick={()=>setCorrTarget({sessionKey:k,pid:p.id,currentStatus:row.status,corrected:row.corrected,original:row.original,session:s.session,date:s.date,topic:s.topic})} title={row.corrected?`Click to correct (was: ${row.original})`:"Click to correct"} style={{cursor:"pointer",display:"inline-block"}}><AttCell status={row.status} corrected={row.corrected} size={26}/></div></td>;})}</tr>;})}</tbody>
      </table>}
    </div>}
    {cohortParts.length>0&&<div style={{marginTop:16,background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,padding:16}}><div style={{fontSize:10,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em",marginBottom:12}}>Attendance Summary — {(cohorts||[]).find(c=>c.id===+cohort)?.name}</div><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",gap:8}}>{cohortParts.map(p=>{const s=attStats(p.id);return <div key={p.id} style={{background:s.rate<80?T.redBg:T.panelAlt,border:`1px solid ${s.rate<80?T.redBd:T.border}`,borderRadius:8,padding:"10px 12px"}}><div style={{fontWeight:700,fontSize:12,marginBottom:4}}>{p.first} {p.last}</div><Bar val={s.rate}/><div style={{display:"flex",gap:8,marginTop:5,fontSize:10}}><span style={{color:T.green,fontWeight:700}}>P:{s.present}</span><span style={{color:T.amber,fontWeight:700}}>T:{s.tardy}</span><span style={{color:T.purple,fontWeight:700}}>E:{s.excused}</span><span style={{color:T.red,fontWeight:700}}>A:{s.absent}</span>{s.corrections>0&&<span style={{color:T.orange,fontWeight:700}}>✎{s.corrections}</span>}</div></div>;})}</div></div>}
    {corrTarget&&<CorrectionModal target={corrTarget} participants={participants} onSubmit={submitCorrection} onClose={()=>setCorrTarget(null)}/>}
  </div>;
};

// ─────────────────────────────────────────────
// COMPLIANCE TAB
// ─────────────────────────────────────────────
const SnapKpiBanner=({snapParts})=>{
  if(!snapParts||snapParts.length===0)return null;
  const itaVerified=snapParts.filter(p=>p.ita_verified).length;
  const active=snapParts.filter(p=>p.status==="Active").length;
  const completed=snapParts.filter(p=>p.status==="Completed").length;
  const wfTrack=snapParts.filter(p=>p.snap_track==="Workforce Development").length;
  const jsTrack=snapParts.filter(p=>p.snap_track==="Job Search").length;
  const goalPct=Math.round((itaVerified/150)*100);
  const transferred=snapParts.filter(p=>p.snap_transfer_to).length;
  return (
    <div style={{background:"#0c1a2e",borderRadius:10,padding:"14px 18px",marginBottom:16,border:"2px solid #1d4ed8"}}>
      <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:12}}>
        <span style={{fontSize:18}}>🥗</span>
        <div>
          <div style={{fontWeight:900,fontSize:13,color:"#fff",letterSpacing:"-.01em"}}>SNAP E&T Program — DOES / ITA Funded</div>
          <div style={{fontSize:10,color:"rgba(255,255,255,.5)",marginTop:1}}>Not HELC-licensed · Tracked separately from HELC compliance · Monitor: Mr. White (DOES) · Goal: 150 by Jun 1, 2026</div>
        </div>
        <div style={{marginLeft:"auto",textAlign:"right"}}>
          <div style={{fontSize:22,fontWeight:900,color:goalPct>=80?"#4ade80":goalPct>=50?"#fbbf24":"#f87171",fontFamily:"monospace"}}>{itaVerified}/150</div>
          <div style={{fontSize:10,color:"rgba(255,255,255,.5)"}}>ITA Verified</div>
        </div>
      </div>
      <div style={{marginBottom:12}}>
        <div style={{background:"rgba(255,255,255,.1)",borderRadius:99,height:8,overflow:"hidden"}}>
          <div style={{width:`${Math.min(goalPct,100)}%`,height:"100%",borderRadius:99,background:goalPct>=80?"#4ade80":goalPct>=50?"#fbbf24":"#f87171",transition:"width .3s"}}/>
        </div>
        <div style={{fontSize:10,color:"rgba(255,255,255,.4)",marginTop:3}}>{goalPct}% of 150-participant goal · Enrollment deadline: June 1, 2026</div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:8}}>
        {[{label:"Enrolled",val:snapParts.length,color:"#60a5fa"},{label:"ITA Verified",val:itaVerified,color:"#4ade80"},{label:"Active",val:active,color:"#34d399"},{label:"Completed",val:completed,color:"#a78bfa"},{label:"WF Development",val:wfTrack,color:"#fb923c"},{label:"Job Search",val:jsTrack,color:"#f472b6"}].map(k=>(
          <div key={k.label} style={{background:"rgba(255,255,255,.06)",borderRadius:8,padding:"8px 10px",textAlign:"center"}}>
            <div style={{fontSize:18,fontWeight:900,color:k.color,fontFamily:"monospace"}}>{k.val}</div>
            <div style={{fontSize:9,color:"rgba(255,255,255,.5)",textTransform:"uppercase",letterSpacing:".05em",marginTop:2}}>{k.label}</div>
          </div>
        ))}
      </div>
      {transferred>0&&<div style={{marginTop:10,fontSize:11,color:"#93c5fd",fontWeight:600}}>↗ {transferred} participant{transferred>1?"s":""} transferred to a HELC program — now tracked under HELC compliance</div>}
    </div>
  );
};

const ComplianceTab=({participants})=>{
  const helcParts=helcParticipants(participants);
  const critical=HELC_GAPS.filter(g=>g.sev==="CRITICAL");
  const high=HELC_GAPS.filter(g=>g.sev==="HIGH");
  const missingDocSummary=DOC_TYPES.map(dt=>{
    const missing=helcParts.filter(p=>!p.docs[dt.key]);
    return {...dt,missing_count:missing.length,missing_names:missing.map(p=>`${p.first} ${p.last}`)};
  });

  return <div style={{display:"flex",flexDirection:"column",gap:16}}>
    <Callout type="danger"><strong>HELC Provisional License:</strong> Feb 24, 2026 – Feb 28, 2027 · Renewal due Dec 31, 2026 · OSSE oversight</Callout>

    <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,overflow:"hidden"}}>
      <div style={{padding:"12px 16px",borderBottom:`1px solid ${T.border}`,background:T.navyAlt}}>
        <div style={{fontWeight:800,color:"#fff",fontSize:13}}>🚨 HELC Compliance Gaps — Action Required</div>
      </div>
      <div style={{padding:16,display:"flex",flexDirection:"column",gap:10}}>
        {[...critical,...high].map(g=>(
          <div key={g.id} style={{display:"flex",gap:12,alignItems:"center",padding:"10px 12px",borderRadius:8,background:g.sev==="CRITICAL"?T.redBg:T.amberBg,border:`1px solid ${g.sev==="CRITICAL"?T.redBd:T.amberBd}`}}>
            <span style={{fontSize:10,fontWeight:800,padding:"2px 6px",borderRadius:3,background:g.sev==="CRITICAL"?T.red:T.amber,color:"#fff",flexShrink:0}}>{g.sev}</span>
            <div style={{flex:1}}>
              <div style={{fontSize:12,fontWeight:700}}>{g.item}</div>
              <div style={{fontSize:10,color:T.textMid}}>Owner: {g.owner} · Due: {g.due}</div>
              <Bar val={g.pct} h={4}/>
            </div>
            <span style={{...mono,fontSize:11,fontWeight:800,color:T.textMid}}>{g.pct}%</span>
          </div>
        ))}
      </div>
    </div>

    {/* Document Vault Summary */}
    <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,overflow:"hidden"}}>
      <div style={{padding:"12px 16px",borderBottom:`1px solid ${T.border}`,background:"#f8fafc"}}>
        <div style={{fontWeight:800,color:T.text,fontSize:13}}>📁 Participant Document Compliance — HELC Enrollees Only</div>
        <div style={{fontSize:11,color:T.textSoft,marginTop:2}}>Per HELC Sec 5 — required docs within 72h of Day 1 · SNAP participants excluded from this count</div>
      </div>
      <div style={{padding:16,display:"flex",flexDirection:"column",gap:10}}>
        {missingDocSummary.map(doc=>{
          const onFile=helcParts.length-doc.missing_count;
          const pct=helcParts.length>0?Math.round((onFile/helcParts.length)*100):0;
          return <div key={doc.key} style={{padding:"11px 14px",borderRadius:8,border:`1px solid ${doc.req&&doc.missing_count>0?T.redBd:T.border}`,background:doc.req&&doc.missing_count>0?T.redBg:T.panelAlt}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:6}}>
              <span style={{fontSize:18}}>{doc.icon}</span>
              <div style={{flex:1}}>
                <span style={{fontSize:12,fontWeight:700}}>{doc.label}</span>
                {doc.req&&<span style={{marginLeft:6,fontSize:10,color:T.red,fontWeight:700}}>REQUIRED</span>}
              </div>
              <span style={{...mono,fontWeight:800,fontSize:12,color:doc.missing_count>0&&doc.req?T.red:T.green}}>{onFile}/{helcParts.length}</span>
            </div>
            <Bar val={pct} h={6}/>
            {doc.missing_count>0&&<div style={{fontSize:10,color:T.textMid,marginTop:5}}>
              Missing: {doc.missing_names.join(", ")}
            </div>}
          </div>;
        })}
      </div>
    </div>
  </div>;
};

// ─────────────────────────────────────────────
// AUDIT LOG TAB
// ─────────────────────────────────────────────
const AuditTab=({log})=>{
  const [filter,setFilter]=useState("All");
  const [search,setSearch]=useState("");
  const allActions=[...new Set(log.map(e=>e.action))];
  const filtered=log.filter(e=>(filter==="All"||e.action===filter)&&(!search||e.summary.toLowerCase().includes(search.toLowerCase())||e.by.toLowerCase().includes(search.toLowerCase())));

  const actionColor=(a)=>{
    if(a==="DOC_UPLOAD")return{bg:"#e0f2fe",fg:"#0369a1",bd:"#7dd3fc"};
    if(a==="DOC_REMOVE")return{bg:T.redBg,fg:T.red,bd:T.redBd};
    if(a==="ATT_CORRECTION")return{bg:T.orangeBg,fg:T.orange,bd:T.orangeBd};
    if(a==="LOA_GRANT")return{bg:T.purpleBg,fg:T.purple,bd:T.purpleBd};
    if(a==="STATUS_CHANGE")return{bg:T.amberBg,fg:T.amber,bd:T.amberBd};
    if(a==="COHORT_ASSIGN")return{bg:"#dbeafe",fg:"#1d4ed8",bd:"#93c5fd"};
    if(a==="COHORT_DROP")return{bg:T.redBg,fg:T.red,bd:T.redBd};
    if(a==="UPDATE")return{bg:T.blueFaint,fg:T.blue,bd:"#bfdbfe"};
    return{bg:"#f1f5f9",fg:T.textMid,bd:T.border};
  };

  return <div>
    <div style={{display:"flex",gap:8,alignItems:"center",marginBottom:12,flexWrap:"wrap"}}>
      <FInput placeholder="🔍 Search audit entries…" value={search} onChange={e=>setSearch(e.target.value)} style={{width:220,fontSize:12}}/>
      <FSelect value={filter} onChange={e=>setFilter(e.target.value)} style={{width:180,fontSize:12}}>
        <option value="All">All Actions</option>
        {allActions.map(a=><option key={a}>{a}</option>)}
      </FSelect>
      <span style={{fontSize:11,color:T.textSoft,marginLeft:"auto"}}>{filtered.length} entries</span>
    </div>
    <div style={{display:"flex",flexDirection:"column",gap:6}}>
      {filtered.map(e=>{
        const ac=actionColor(e.action);
        return <div key={e.id} style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px 14px",display:"flex",gap:12,alignItems:"flex-start"}}>
          <div style={{flexShrink:0,marginTop:2}}>
            <span style={{fontSize:9,fontWeight:800,padding:"2px 6px",borderRadius:3,background:ac.bg,color:ac.fg,border:`1px solid ${ac.bd}`,display:"block",textAlign:"center",whiteSpace:"nowrap"}}>{e.action}</span>
            {e.sensitive&&<span style={{fontSize:8,fontWeight:800,padding:"1px 5px",borderRadius:3,background:T.redBg,color:T.red,border:`1px solid ${T.redBd}`,display:"block",textAlign:"center",marginTop:3}}>HELC_SENS</span>}
          </div>
          <div style={{flex:1}}>
            <div style={{fontSize:11,fontWeight:700,marginBottom:2,...mono,color:T.blue}}>{e.eid}</div>
            <div style={{fontSize:12,color:T.text}}>{e.summary}</div>
            <div style={{fontSize:10,color:T.textSoft,marginTop:3}}>By: {e.by} · {e.ts}</div>
          </div>
        </div>;
      })}
      {filtered.length===0&&<div style={{padding:32,textAlign:"center",color:T.textSoft}}>No audit entries match filters</div>}
    </div>
  </div>;
};


// ─────────────────────────────────────────────
// STUDENT PORTAL DASHBOARD
// ─────────────────────────────────────────────
const StudentDashboard = ({participants}) => {
  const [selectedId, setSelectedId] = useState(participants[0]?.id || "CT-2026-0001");
  const [feedbackForm, setFeedbackForm] = useState({rating:"",liked:"",improved:"",recommend:"",comments:""});
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [loaModal, setLoaModal] = useState(false);
  const [loaForm, setLoaForm] = useState({reason:"",return_date:"",supporting:""});

  const p = participants.find(x => x.id === selectedId) || participants[0];
  const prog = PROGRAMS.find(pr => pr.id === p?.program_id);
  const sapMet = p ? sapCheck(p.att, p.score) : false;
  const docsMissing = p ? DOC_TYPES.filter(d => !p.docs[d.key]) : [];
  const reqMissing = docsMissing.filter(d => d.req);

  const phases = [
    {label:"Application & Intake",done:true,icon:"📋"},
    {label:"Enrollment & Orientation",done:true,icon:"📝"},
    {label:"Active Instruction",done:p?.status!=="Active",current:p?.status==="Active",icon:"📚"},
    {label:"Exam Preparation",done:p?.cert_result!==null,current:p?.status==="Completed"&&!p?.employer,icon:"🎯"},
    {label:"Certification Exam",done:p?.cert_result==="Pass",icon:"🏆"},
    {label:"Job Placement",done:!!p?.employer,current:p?.cert_result==="Pass"&&!p?.employer,icon:"💼"},
  ];

  if (!p) return <div style={{padding:40,textAlign:"center",color:T.textSoft}}>No participant data.</div>;

  return (
    <div style={{display:"flex",flexDirection:"column",gap:18}}>
      {/* Demo switcher */}
      <div style={{display:"flex",gap:6,flexWrap:"wrap",alignItems:"center",background:T.panel,padding:8,borderRadius:8,border:`1px solid ${T.border}`}}>
        <span style={{fontSize:11,color:T.textSoft,fontWeight:700}}>DEMO — View as:</span>
        {participants.slice(0,6).map(x=>(
          <button key={x.id} onClick={()=>setSelectedId(x.id)} style={{
            background:selectedId===x.id?T.teal:T.bg,color:selectedId===x.id?"#fff":T.textMid,
            border:`1px solid ${selectedId===x.id?T.teal:T.border}`,borderRadius:6,padding:"4px 10px",fontSize:11,cursor:"pointer",fontWeight:600
          }}>{x.first} {x.last}</button>
        ))}
      </div>

      {/* Student header card */}
      <div style={{background:`linear-gradient(135deg,${T.teal},#0a5c6e)`,borderRadius:12,padding:"22px 26px",color:"#fff"}}>
        <div style={{display:"flex",gap:16,alignItems:"flex-start",flexWrap:"wrap"}}>
          <div style={{width:52,height:52,borderRadius:99,background:"rgba(255,255,255,.2)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,flexShrink:0}}>🎓</div>
          <div style={{flex:1}}>
            <div style={{fontSize:18,fontWeight:900}}>{p.first} {p.last}</div>
            <div style={{fontSize:12,opacity:.75,marginTop:2,...mono}}>{p.id} · {prog?.name}</div>
            <div style={{display:"flex",gap:8,marginTop:8,flexWrap:"wrap"}}>
              <span style={{background:"rgba(255,255,255,.18)",borderRadius:5,padding:"2px 10px",fontSize:11,fontWeight:700}}>{p.status}</span>
              <span style={{background:"rgba(255,255,255,.18)",borderRadius:5,padding:"2px 10px",fontSize:11,fontWeight:700}}>{p.funding}</span>
              {p.veteran&&<span style={{background:"rgba(255,255,255,.18)",borderRadius:5,padding:"2px 10px",fontSize:11,fontWeight:700}}>🎖 Veteran</span>}
            </div>
          </div>
          <div style={{textAlign:"right"}}>
            <div style={{fontSize:11,opacity:.6}}>Enrolled</div>
            <div style={{fontSize:13,fontWeight:700}}>{p.enroll_date}</div>
            <div style={{fontSize:11,opacity:.6,marginTop:6}}>Ward {p.ward} DC</div>
          </div>
        </div>
      </div>

      {/* Missing docs alert */}
      {reqMissing.length > 0 && (
        <div style={{background:T.amberBg,border:`1px solid ${T.amberBd}`,borderRadius:8,padding:"12px 16px",fontSize:13,color:T.amber}}>
          <strong>⚠ Action Required:</strong> {reqMissing.length} required document{reqMissing.length>1?"s are":" is"} missing from your file:&nbsp;
          {reqMissing.map(d => d.label).join(", ")}. Contact your admissions coordinator.
        </div>
      )}

      {/* LOA alert */}
      {p.loa && (
        <div style={{background:T.purpleBg,border:`1px solid ${T.purpleBd}`,borderRadius:8,padding:"12px 16px",fontSize:13,color:T.purple}}>
          <strong>Leave of Absence Active</strong> — Expected return: {p.loa_return || "TBD"}. Contact your program director to confirm return.
        </div>
      )}

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16}}>
        {/* Journey phases */}
        <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,padding:18}}>
          <div style={{fontWeight:800,fontSize:13,marginBottom:14}}>📍 Your Journey</div>
          <div style={{display:"flex",gap:0,overflowX:"auto",paddingBottom:6}}>
            {phases.map((ph,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",flexShrink:0}}>
                <div style={{textAlign:"center",width:72}}>
                  <div style={{width:32,height:32,borderRadius:99,margin:"0 auto 4px",display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,
                    background:ph.done?"#16a34a":ph.current?T.teal:"#e5e7eb",
                    boxShadow:ph.current?`0 0 0 3px ${T.teal}30`:"none"}}>
                    {ph.done?"✓":ph.icon}
                  </div>
                  <div style={{fontSize:10,fontWeight:ph.current?800:500,color:ph.done?T.green:ph.current?T.teal:T.textSoft,lineHeight:1.3}}>{ph.label}</div>
                </div>
                {i<phases.length-1&&<div style={{width:16,height:2,background:ph.done?"#16a34a":T.border,flexShrink:0,marginBottom:14}}/>}
              </div>
            ))}
          </div>
        </div>

        {/* SAP status */}
        <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,padding:18}}>
          <div style={{fontWeight:800,fontSize:13,marginBottom:10}}>📊 Academic Standing</div>
          <div style={{background:sapMet?T.greenBg:T.redBg,border:`1px solid ${sapMet?T.greenBd:T.redBd}`,borderRadius:8,padding:"10px 14px",marginBottom:12}}>
            <div style={{fontWeight:800,color:sapMet?T.green:T.red,fontSize:13}}>
              {sapMet?"✅ Meeting SAP Standards":"❌ Below SAP Threshold"}
            </div>
            <div style={{fontSize:11,color:T.textMid,marginTop:2}}>HELC minimum: 80% attendance + 70% avg score</div>
          </div>
          <div style={{marginBottom:10}}>
            <div style={{fontSize:11,color:T.textMid,marginBottom:4}}>Attendance Rate (min 80%)</div>
            <Bar val={p.att} h={8}/>
          </div>
          <div>
            <div style={{fontSize:11,color:T.textMid,marginBottom:4}}>Average Score (min 70%)</div>
            <Bar val={p.score} h={8}/>
          </div>
          <div style={{marginTop:12,display:"flex",gap:10,fontSize:12}}>
            <div style={{flex:1,background:T.panelAlt,borderRadius:6,padding:"8px 10px",textAlign:"center"}}>
              <div style={{fontWeight:900,...mono}}>{p.hours_done}h</div>
              <div style={{fontSize:10,color:T.textSoft}}>completed</div>
            </div>
            <div style={{flex:1,background:T.panelAlt,borderRadius:6,padding:"8px 10px",textAlign:"center"}}>
              <div style={{fontWeight:900,...mono}}>{prog?.hours||0}h</div>
              <div style={{fontSize:10,color:T.textSoft}}>required</div>
            </div>
            <div style={{flex:1,background:T.panelAlt,borderRadius:6,padding:"8px 10px",textAlign:"center"}}>
              <div style={{fontWeight:900,...mono,color:p.balance>0?T.red:T.green}}>${p.balance.toLocaleString()}</div>
              <div style={{fontSize:10,color:T.textSoft}}>balance</div>
            </div>
          </div>
        </div>
      </div>

      {/* Document Status */}
      <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,padding:18}}>
        <div style={{fontWeight:800,fontSize:13,marginBottom:12}}>📁 Your Documents ({Object.values(p.docs).filter(Boolean).length}/5)</div>
        <div style={{display:"flex",flexDirection:"column",gap:8}}>
          {DOC_TYPES.map(doc=>{
            const onFile = p.docs[doc.key];
            const fileRef = p.doc_files?.[doc.key];
            return (
              <div key={doc.key} style={{display:"flex",alignItems:"center",gap:12,padding:"10px 12px",borderRadius:8,
                background:onFile?T.greenBg:doc.req?T.redBg:T.panelAlt,
                border:`1px solid ${onFile?T.greenBd:doc.req?T.redBd:T.border}`}}>
                <span style={{fontSize:18,flexShrink:0}}>{doc.icon}</span>
                <div style={{flex:1}}>
                  <div style={{fontSize:12,fontWeight:700}}>{doc.label}{doc.req&&<span style={{color:T.red,marginLeft:3}}>*</span>}</div>
                  {fileRef&&<div style={{fontSize:10,color:T.textSoft,marginTop:1}}>{fileRef.name} · Uploaded {fileRef.uploaded_at}</div>}
                  {!onFile&&<div style={{fontSize:10,color:doc.req?T.red:T.textSoft,marginTop:1}}>{doc.req?"Required — contact admissions":"Optional"}</div>}
                </div>
                <span style={{fontSize:11,fontWeight:700,color:onFile?T.green:doc.req?T.red:T.textSoft}}>{onFile?"✓ On File":"⚠ Missing"}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Certification */}
      <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,padding:18}}>
        <div style={{fontWeight:800,fontSize:13,marginBottom:10}}>🏆 Certification</div>
        {p.cert_result==="Pass"?(
          <div style={{background:T.greenBg,border:`1px solid ${T.greenBd}`,borderRadius:10,padding:"16px",textAlign:"center"}}>
            <div style={{fontSize:28}}>🏆</div>
            <div style={{fontWeight:800,color:T.green,fontSize:15}}>Certified!</div>
            <div style={{fontSize:12,color:T.textMid,marginTop:4}}>{prog?.name}</div>
            {p.employer&&<div style={{marginTop:8,fontSize:12,fontWeight:700,color:T.teal}}>💼 Placed at: {p.employer}</div>}
          </div>
        ):(
          <div style={{background:T.blueFaint,border:"1px solid #bfdbfe",borderRadius:8,padding:"12px 14px"}}>
            <div style={{fontWeight:700,fontSize:13,color:T.blue,marginBottom:4}}>In Progress</div>
            <div style={{fontSize:12,color:T.textMid}}>Program: {prog?.name}</div>
            <div style={{fontSize:12,color:T.textMid}}>Hours: {p.hours_done} / {prog?.hours||0} completed</div>
            <div style={{fontSize:12,color:T.textMid,marginTop:6}}>Maintain SAP (80% att + 70% score) to qualify for exam registration.</div>
          </div>
        )}
      </div>

      {/* Program feedback */}
      {!feedbackSent?(
        <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,padding:18}}>
          <div style={{fontWeight:800,fontSize:13,marginBottom:12}}>💬 Program Feedback</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
            <Field label="Overall Rating">
              <FSelect value={feedbackForm.rating} onChange={e=>setFeedbackForm(f=>({...f,rating:e.target.value}))}>
                <option value="">Select…</option>
                {["5 — Excellent","4 — Good","3 — Average","2 — Below Average","1 — Poor"].map(r=><option key={r}>{r}</option>)}
              </FSelect>
            </Field>
            <Field label="Would Recommend?">
              <FSelect value={feedbackForm.recommend} onChange={e=>setFeedbackForm(f=>({...f,recommend:e.target.value}))}>
                <option value="">Select…</option>
                <option>Yes</option><option>No</option><option>Maybe</option>
              </FSelect>
            </Field>
            <Field label="What did you like?" span={2}>
              <FTextarea rows={2} value={feedbackForm.liked} onChange={e=>setFeedbackForm(f=>({...f,liked:e.target.value}))} placeholder="Facilitator, content, schedule…"/>
            </Field>
            <Field label="What could be improved?" span={2}>
              <FTextarea rows={2} value={feedbackForm.improved} onChange={e=>setFeedbackForm(f=>({...f,improved:e.target.value}))} placeholder="Areas for improvement…"/>
            </Field>
          </div>
          <div style={{display:"flex",justifyContent:"flex-end",marginTop:12}}>
            <Btn sm onClick={()=>setFeedbackSent(true)} disabled={!feedbackForm.rating}>Submit Feedback</Btn>
          </div>
        </div>
      ):(
        <div style={{background:T.greenBg,border:`1px solid ${T.greenBd}`,borderRadius:10,padding:18,textAlign:"center"}}>
          <div style={{fontSize:22}}>✅</div>
          <div style={{fontWeight:800,color:T.green,marginTop:4}}>Feedback Submitted — Thank you!</div>
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────
// BOARD OF DIRECTORS DASHBOARD
// ─────────────────────────────────────────────
const BoardDashboard = ({participants}) => {
  const [meetingLog, setMeetingLog] = useState([
    {id:1,date:"2026-02-24",type:"Special",quorum:true,topics:"Review HELC provisional license approval. Discuss compliance roadmap.",action_items:"Assign gap owners. Set Apr 30 internal deadline for FERPA + Teach-Out policy.",minutes_doc:"Board_Minutes_Feb2026.pdf"},
    {id:2,date:"2026-01-15",type:"Regular",quorum:true,topics:"Q4 2025 financial review. Program enrollment targets for 2026.",action_items:"Approve 2026 budget. Authorize WIOA contract renewal.",minutes_doc:"Board_Minutes_Jan2026.pdf"},
  ]);
  const [showMeetingForm, setShowMeetingForm] = useState(false);
  const [meetingForm, setMeetingForm] = useState({date:"",type:"Regular",quorum:false,topics:"",action_items:""});
  const setMF = (k,v) => setMeetingForm(f=>({...f,[k]:v}));

  const renewal = Math.max(0, Math.floor((new Date("2026-12-31") - new Date()) / (1000*60*60*24)));
  const active = participants.filter(p=>p.status==="Active").length;
  const completed = participants.filter(p=>p.status==="Completed").length;
  const certPassed = participants.filter(p=>p.cert_result==="Pass").length;
  const placed = participants.filter(p=>p.employer).length;
  const avgAtt = participants.length > 0 ? Math.round(participants.reduce((a,p)=>a+p.att,0)/participants.length) : 0;
  const avgScore = participants.length > 0 ? Math.round(participants.reduce((a,p)=>a+p.score,0)/participants.length) : 0;
  const sapMet = participants.filter(p=>sapCheck(p.att,p.score)).length;
  const critGaps = HELC_GAPS.filter(g=>g.sev==="CRITICAL").length;
  const missingDocs = participants.filter(p=>DOC_TYPES.some(d=>d.req&&!p.docs[d.key])).length;

  const programBreakdown = PROGRAMS.map(prog=>{
    const enrolled = participants.filter(p=>p.program_id===prog.id);
    const active_c = enrolled.filter(p=>p.status==="Active").length;
    const comp = enrolled.filter(p=>p.status==="Completed").length;
    const rev = enrolled.reduce((a,p)=>a+p.paid,0);
    return {...prog, enrolled_count:enrolled.length, active:active_c, completed:comp, revenue:rev};
  }).filter(p=>p.enrolled_count>0);

  const boardItems = [
    {due:"Apr 15",item:"AI Fundamentals Cost Disclosure Update",owner:"Ramsey Dimando",boardAction:false,status:"Open"},
    {due:"Apr 30",item:"Teach-Out / Closure Policy Adoption",owner:"Kevin Pryor",boardAction:true,status:"Open"},
    {due:"Apr 30",item:"FERPA Policy Document Ratification",owner:"Veda Woods",boardAction:true,status:"Open"},
    {due:"Jun 30",item:"Financial Solvency Filing Review",owner:"Kevin Pryor",boardAction:true,status:"Open"},
    {due:"Nov 1",item:"Renewal Application Internal Deadline",owner:"All Board",boardAction:true,status:"Upcoming"},
    {due:"Dec 31",item:"HELC License Renewal Submission",owner:"Kevin Pryor",boardAction:false,status:"Upcoming"},
  ];

  const submitMeeting = () => {
    if(!meetingForm.date||!meetingForm.topics) return;
    setMeetingLog(l=>[{id:l.length+1,...meetingForm,minutes_doc:"Pending upload"},...l]);
    setShowMeetingForm(false);
    setMeetingForm({date:"",type:"Regular",quorum:false,topics:"",action_items:""});
  };

  return (
    <div style={{display:"flex",flexDirection:"column",gap:18}}>
      {/* License renewal banner */}
      <div style={{background:"linear-gradient(135deg,#4c1d95,#6d28d9)",borderRadius:12,padding:"18px 24px",color:"#fff",display:"flex",gap:20,alignItems:"center",flexWrap:"wrap"}}>
        <div style={{fontSize:32}}>🏛️</div>
        <div style={{flex:1}}>
          <div style={{fontWeight:900,fontSize:15}}>HELC Provisional License — Renewal Required</div>
          <div style={{fontSize:12,opacity:.8,marginTop:2}}>Current license: Feb 24, 2026 – Feb 28, 2027 · OSSE oversight · DC</div>
          <div style={{fontSize:11,opacity:.65,marginTop:1}}>Internal board deadline: Nov 1, 2026 · Submission deadline: Dec 31, 2026</div>
        </div>
        <div style={{textAlign:"center",background:"rgba(255,255,255,.15)",borderRadius:10,padding:"12px 20px"}}>
          <div style={{fontWeight:900,fontSize:28,...mono}}>{renewal}</div>
          <div style={{fontSize:11,opacity:.8}}>days remaining</div>
        </div>
      </div>

      {/* Board action items */}
      <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,overflow:"hidden"}}>
        <div style={{padding:"12px 16px",borderBottom:`1px solid ${T.border}`,display:"flex",justifyContent:"space-between",alignItems:"center",background:"#faf5ff"}}>
          <div>
            <div style={{fontWeight:800,fontSize:13,color:"#4c1d95"}}>📋 Board Action Items — Renewal Roadmap</div>
            <div style={{fontSize:11,color:T.textSoft,marginTop:2}}>{boardItems.filter(i=>i.boardAction).length} items requiring board vote</div>
          </div>
          <Btn sm onClick={()=>setShowMeetingForm(true)}>+ Log Board Meeting</Btn>
        </div>
        <div style={{display:"flex",flexDirection:"column"}}>
          {boardItems.map((item,i)=>(
            <div key={i} style={{display:"flex",gap:12,padding:"11px 16px",borderBottom:i<boardItems.length-1?`1px solid ${T.border}`:undefined,alignItems:"center",background:item.boardAction?T.purpleBg:"transparent"}}>
              <span style={{fontSize:10,fontWeight:800,...mono,color:T.textSoft,minWidth:40,flexShrink:0}}>{item.due}</span>
              <div style={{flex:1,fontSize:12,fontWeight:700}}>{item.item}</div>
              <div style={{fontSize:10,color:T.textMid,minWidth:100,textAlign:"right"}}>{item.owner}</div>
              {item.boardAction&&<span style={{background:T.amberBg,color:T.amber,border:`1px solid ${T.amberBd}`,borderRadius:4,padding:"2px 7px",fontSize:10,fontWeight:800,whiteSpace:"nowrap"}}>⭐ Board Vote</span>}
              <span style={{fontSize:10,fontWeight:700,color:item.status==="Open"?T.red:T.textSoft}}>{item.status}</span>
            </div>
          ))}
        </div>
      </div>

      {/* KPI summary — no PII */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:10}}>
        <Kpi label="Total Enrolled" val={participants.length} icon="👥" color={T.teal}/>
        <Kpi label="Active" val={active} color={T.blue}/>
        <Kpi label="Completed" val={completed} color={T.green}/>
        <Kpi label="Certified (Pass)" val={certPassed} color={T.green}/>
        <Kpi label="Job Placed" val={placed} color={T.teal}/>
        <Kpi label="SAP Met" val={`${sapMet}/${participants.length}`} color={T.green}/>
        <Kpi label="Avg Attendance" val={`${avgAtt}%`} color={avgAtt>=80?T.green:T.red} alert={avgAtt<80}/>
        <Kpi label="HELC Critical Gaps" val={critGaps} alert={critGaps>0} icon="🚨"/>
      </div>

      {/* Program breakdown — aggregate, no PII */}
      <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,overflow:"hidden"}}>
        <div style={{padding:"12px 16px",borderBottom:`1px solid ${T.border}`,fontWeight:800,fontSize:13}}>📊 Program Performance Summary</div>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
          <thead>
            <tr style={{background:"#f8fafc",borderBottom:`1px solid ${T.border}`}}>
              {["Program","Enrolled","Active","Completed","Revenue"].map(h=>(
                <th key={h} style={{padding:"8px 14px",textAlign:"left",fontSize:9,fontWeight:800,color:T.textSoft,textTransform:"uppercase",letterSpacing:".06em"}}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {programBreakdown.map((prog,i)=>(
              <tr key={prog.id} style={{borderBottom:`1px solid ${T.border}`,background:i%2===0?T.panel:T.rowHover}}>
                <td style={{padding:"10px 14px",fontWeight:700}}>{prog.name}</td>
                <td style={{padding:"10px 14px",...mono,fontWeight:800}}>{prog.enrolled_count}</td>
                <td style={{padding:"10px 14px"}}><span style={{background:T.blueLight,color:T.blue,borderRadius:4,padding:"2px 8px",fontSize:10,fontWeight:700}}>{prog.active}</span></td>
                <td style={{padding:"10px 14px"}}><span style={{background:T.greenBg,color:T.green,borderRadius:4,padding:"2px 8px",fontSize:10,fontWeight:700}}>{prog.completed}</span></td>
                <td style={{padding:"10px 14px",...mono,fontWeight:800,color:T.green}}>${prog.revenue.toLocaleString()}</td>
              </tr>
            ))}
            <tr style={{background:"#f8fafc",borderTop:`2px solid ${T.border}`}}>
              <td style={{padding:"10px 14px",fontWeight:900,color:T.navy}}>TOTAL</td>
              <td style={{padding:"10px 14px",...mono,fontWeight:900}}>{participants.length}</td>
              <td style={{padding:"10px 14px",...mono,fontWeight:900}}>{active}</td>
              <td style={{padding:"10px 14px",...mono,fontWeight:900}}>{completed}</td>
              <td style={{padding:"10px 14px",...mono,fontWeight:900,color:T.green}}>${participants.reduce((a,p)=>a+p.paid,0).toLocaleString()}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Document compliance — aggregate for board */}
      <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,padding:16}}>
        <div style={{fontWeight:800,fontSize:13,marginBottom:12}}>📁 Document Compliance — Aggregate</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(160px,1fr))",gap:8}}>
          {DOC_TYPES.map(doc=>{
            const onFile = participants.filter(p=>p.docs[doc.key]).length;
            const pct = participants.length > 0 ? Math.round((onFile/participants.length)*100) : 0;
            return (
              <div key={doc.key} style={{background:T.panelAlt,border:`1px solid ${doc.req&&pct<100?T.amberBd:T.border}`,borderRadius:8,padding:"10px 12px"}}>
                <div style={{fontSize:14,marginBottom:4}}>{doc.icon}</div>
                <div style={{fontSize:11,fontWeight:700,marginBottom:4}}>{doc.label}</div>
                <div style={{...mono,fontWeight:900,fontSize:14,color:pct===100?T.green:doc.req?T.amber:T.textMid}}>{onFile}/{participants.length}</div>
                <Bar val={pct} h={5}/>
              </div>
            );
          })}
        </div>
      </div>

      {/* Board meeting log */}
      <div style={{background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,overflow:"hidden"}}>
        <div style={{padding:"12px 16px",borderBottom:`1px solid ${T.border}`,fontWeight:800,fontSize:13}}>📝 Board Meeting Log</div>
        <div style={{display:"flex",flexDirection:"column"}}>
          {meetingLog.map((m,i)=>(
            <div key={m.id} style={{padding:"12px 16px",borderBottom:i<meetingLog.length-1?`1px solid ${T.border}`:undefined}}>
              <div style={{display:"flex",gap:12,alignItems:"flex-start"}}>
                <div style={{...mono,fontSize:11,color:T.textSoft,minWidth:80,flexShrink:0}}>{m.date}</div>
                <div style={{flex:1}}>
                  <div style={{display:"flex",gap:6,marginBottom:4}}>
                    <span style={{fontSize:10,fontWeight:700,background:T.purpleBg,color:T.purple,border:`1px solid ${T.purpleBd}`,borderRadius:4,padding:"1px 6px"}}>{m.type}</span>
                    {m.quorum&&<span style={{fontSize:10,fontWeight:700,background:T.greenBg,color:T.green,border:`1px solid ${T.greenBd}`,borderRadius:4,padding:"1px 6px"}}>Quorum</span>}
                  </div>
                  <div style={{fontSize:12,fontWeight:600,marginBottom:3}}>{m.topics}</div>
                  {m.action_items&&<div style={{fontSize:11,color:T.textMid}}>Actions: {m.action_items}</div>}
                  {m.minutes_doc&&<div style={{fontSize:10,color:T.teal,marginTop:3}}>📄 {m.minutes_doc}</div>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Log meeting form */}
      {showMeetingForm && (
        <Mini title="Log Board Meeting" onClose={()=>setShowMeetingForm(false)} wide>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <Field label="Meeting Date" required><FInput type="date" value={meetingForm.date} onChange={e=>setMF("date",e.target.value)}/></Field>
            <Field label="Meeting Type"><FSelect value={meetingForm.type} onChange={e=>setMF("type",e.target.value)}><option>Regular</option><option>Special</option><option>Emergency</option></FSelect></Field>
            <Field label="Quorum Achieved"><FSelect value={meetingForm.quorum?"yes":"no"} onChange={e=>setMF("quorum",e.target.value==="yes")}><option value="yes">Yes</option><option value="no">No</option></FSelect></Field>
            <Field label="Topics Covered" span={2}><FTextarea rows={3} value={meetingForm.topics} onChange={e=>setMF("topics",e.target.value)} placeholder="Agenda items discussed…"/></Field>
            <Field label="Action Items" span={2}><FTextarea rows={2} value={meetingForm.action_items} onChange={e=>setMF("action_items",e.target.value)} placeholder="Decisions made, votes taken, follow-up assigned…"/></Field>
          </div>
          <div style={{display:"flex",justifyContent:"flex-end",gap:8,marginTop:16}}>
            <Btn variant="secondary" sm onClick={()=>setShowMeetingForm(false)}>Cancel</Btn>
            <Btn variant="success" sm onClick={submitMeeting}>Save Meeting</Btn>
          </div>
        </Mini>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────
// APP ROOT — MULTI-ROLE
// ─────────────────────────────────────────────
const ROLES = [
  {id:"admin",   label:"Admin / Program Director", color:T.navy,    icon:"⚙️",  desc:"Full operational access"},
  {id:"student", label:"Student Portal",           color:T.teal,    icon:"🎓",  desc:"Personal progress & documents"},
  {id:"board",   label:"Board of Directors",       color:"#6d28d9", icon:"🏛️", desc:"Governance & oversight — no PII"},
];

export default function App(){
  const [participants,setParticipants] = useState([]);
  const [cohorts,setCohorts] = useState([]);
  const [attendance,setAttendance] = useState({});
  const [loading,setLoading] = useState(true);
  const [dbError,setDbError] = useState(null);
  const [tab,setTab] = useState("participants");
  const {log:auditLog,add:addAudit} = useAuditLog();
  const [editTarget,setEditTarget] = useState(null);
  const [showAdd,setShowAdd] = useState(false);
  const [role,setRole] = useState("admin");
  const [showRoles,setShowRoles] = useState(false);
  const curr = ROLES.find(r=>r.id===role);

  // Load data from Supabase on mount
  useEffect(()=>{
    const load = async ()=>{
      try {
        const [parts,cohs] = await Promise.all([fetchParticipants(),fetchCohorts()]);
        // Fall back to seed data if DB is empty
        setParticipants(parts.length>0?parts:SEED_PARTICIPANTS);
        setCohorts(cohs.length>0?cohs:INIT_COHORTS);
      } catch (err) {
        console.error("DB load error:",err);
        setDbError(err?.message||"Failed to load data");
        setParticipants(SEED_PARTICIPANTS);
        setCohorts(INIT_COHORTS);
      } finally {
        setLoading(false);
      }
    };
    load();
  },[]);

  // Load attendance per cohort once cohorts are loaded
  useEffect(()=>{
    if(loading||cohorts.length===0)return;
    Promise.all(cohorts.map((c)=>fetchAttendance(c.id)))
      .then((results)=>{
        const byKey={};
        cohorts.forEach((c,i)=>{
          (results[i]||[]).forEach((r)=>{
            const key=`${c.id}_${r.session_num}`;
            if(!byKey[key])byKey[key]={cohort_id:c.id,session:r.session_num,date:r.session_date||r.date||"",topic:r.topic||"",pids:[],rows:{}};
            byKey[key].rows[r.participant_id]={status:r.status,corrected:r.corrected??false,original:r.original??null,corr_reason:r.corr_reason,corr_by:r.corr_by,corr_ts:r.corr_ts};
          });
        });
        Object.keys(byKey).forEach((k)=>{ byKey[k].pids=Object.keys(byKey[k].rows); });
        setAttendance(Object.keys(byKey).length>0?byKey:buildAttendance());
      })
      .catch((err)=>{ console.error("Attendance load failed:",err); setAttendance(buildAttendance()); });
  },[loading,cohorts]);

  const renewal = Math.max(0, Math.floor((new Date("2026-12-31")-new Date())/(1000*60*60*24)));
  const helcParts = helcParticipants(participants);
  const snapParts = snapParticipants(participants);
  const active = helcParts.filter(p=>p.status==="Active").length;
  const completed = helcParts.filter(p=>p.status==="Completed").length;
  const loa = helcParts.filter(p=>p.status==="LOA").length;
  const atRisk = helcParts.filter(p=>p.status==="Active"&&(p.att<80||p.score<70)).length;
  const critGaps = HELC_GAPS.filter(g=>g.sev==="CRITICAL").length;
  const missingRequiredDocs = helcParts.filter(p=>DOC_TYPES.some(d=>d.req&&!p.docs[d.key])).length;

  const navTabs = [
    {id:"participants",label:"👥 Participants"},
    {id:"cohorts",label:`🗂 Cohorts (${cohorts.length})`},
    {id:"attendance",label:"📋 Attendance"},
    {id:"compliance",label:`⚠ Compliance (${critGaps})`},
    {id:"audit",label:`🔍 Audit Log (${auditLog.length})`},
  ];

  const handleSave = async (updated) => {
    try {
      const saved = await upsertParticipant({
        ...updated,
        balance: updated.tuition - (updated.paid || 0),
      });
      setParticipants((ps)=>ps.map((p)=>p.id===(saved?.id??updated.id)?(saved??{...updated,balance:updated.tuition-(updated.paid||0)}):p));
    } catch (err) {
      console.error("Save error:",err);
      setParticipants((ps)=>ps.map((p)=>p.id===updated.id?{...updated,balance:updated.tuition-(updated.paid||0)}:p));
    }
  };
  const handleAdd = async (p) => {
    try {
      const saved = await insertParticipant(p);
      setParticipants((ps)=>[...ps,saved??p]);
    } catch (err) {
      console.error("Insert error:",err);
      setParticipants((ps)=>[...ps,p]);
    }
    setShowAdd(false);
    addAudit("ENROLL","participants",p.id,`${p.first} ${p.last} enrolled in ${PROGRAMS.find((x)=>x.id===p.program_id)?.name}`,p.funding);
  };
  const handleAttUpdate = async (key,pid,data) => {
    const [cohortId,sessionNum] = key.split("_");
    const session = attendance[key];
    try {
      await upsertAttendance({
        cohort_id:+cohortId,
        session_num:+sessionNum,
        participant_id:pid,
        status:data.status,
        corrected:data.corrected,
        original:data.original,
        corr_reason:data.corr_reason,
        corr_by:data.corr_by,
        corr_ts:data.corr_ts,
        session_date:session?.date,
        topic:session?.topic,
      });
      setAttendance((a)=>({...a,[key]:{...a[key],rows:{...a[key].rows,[pid]:{...a[key].rows[pid],...data}}}}));
    } catch (err) {
      alert("Failed to update attendance: "+(err?.message||err));
    }
  };

  const onCreateCohort = async (newCohort) => {
    try {
      const saved = await insertCohort(newCohort);
      setCohorts((cs)=>[...cs,saved??newCohort]);
      addAudit("COHORT_CREATE","cohorts",`COHORT-${saved?.id??newCohort.id}`,`Cohort created: ${newCohort.name} · Program: ${PROGRAMS.find((p)=>p.id===newCohort.prog)?.name} · Start: ${newCohort.start}`,"Admin",false);
      return saved??newCohort;
    } catch (err) {
      alert("Failed to create cohort: "+(err?.message||err));
    }
  };
  const onAddToCohort = async (cid,pid) => {
    const p = participants.find((x)=>x.id===pid);
    const cohort = cohorts.find((c)=>c.id===cid);
    if(!p||!cohort)return;
    try {
      await upsertParticipant({...p,cohort_id:cid});
      setParticipants((ps)=>ps.map((x)=>x.id===pid?{...x,cohort_id:cid}:x));
      addAudit("COHORT_ASSIGN","cohorts",`COHORT-${cid}/${pid}`,`${p.first} ${p.last} assigned to cohort: ${cohort.name}`,"Admin",false);
    } catch (err) {
      alert("Failed to assign: "+(err?.message||err));
    }
  };
  const onRemoveFromCohort = async (cid,pid) => {
    const p = participants.find((x)=>x.id===pid);
    const cohort = cohorts.find((c)=>c.id===cid);
    try {
      await upsertParticipant({...p,cohort_id:null});
      setParticipants((ps)=>ps.map((x)=>x.id===pid?{...x,cohort_id:null}:x));
      addAudit("COHORT_REMOVE","cohorts",`COHORT-${cid}/${pid}`,`${p?.first} ${p?.last} removed from cohort: ${cohort?.name}`,"Admin",false);
    } catch (err) {
      alert("Failed to remove: "+(err?.message||err));
    }
  };
  const onUpdateCohortStatus = async (cid,status) => {
    try {
      await updateCohort(cid,{status});
      setCohorts((cs)=>cs.map((c)=>c.id===cid?{...c,status}:c));
      addAudit("COHORT_STATUS","cohorts",`COHORT-${cid}`,`Cohort status changed to: ${status}`,"Admin",false);
    } catch (err) {
      alert("Failed to update status: "+(err?.message||err));
    }
  };

  if(loading)return(
    <div style={{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",background:T.navy,flexDirection:"column",gap:12}}>
      <div style={{fontSize:32}}>⚙️</div>
      <div style={{color:"#fff",fontWeight:700,fontSize:16}}>Loading Community Tech Platform...</div>
      {dbError&&<div style={{color:T.red,fontSize:12,marginTop:8}}>DB Error: {dbError} — running on local data</div>}
    </div>
  );

  return (
    <div style={{minHeight:"100vh",background:T.bg,fontFamily:"'DM Sans','Nunito Sans',system-ui,sans-serif",color:T.text}}>
      {/* Top Bar */}
      <div style={{background:T.navy,padding:"0 24px",position:"sticky",top:0,zIndex:300}}>
        <div style={{maxWidth:1400,margin:"0 auto",display:"flex",alignItems:"center",gap:12,height:52}}>
          <div style={{fontWeight:900,fontSize:15,color:"#fff",letterSpacing:"-.02em"}}>Community Tech LLC</div>
          <div style={{fontSize:10,fontWeight:700,background:"rgba(255,255,255,.12)",color:"rgba(255,255,255,.7)",borderRadius:4,padding:"2px 8px",flexShrink:0}}>
            {curr.icon} {curr.label}
          </div>
          <div style={{flex:1}}/>
          <div style={{display:"flex",gap:8,alignItems:"center"}}>
            <span style={{background:T.greenBg,border:`1px solid ${T.greenBd}`,borderRadius:99,padding:"3px 10px",fontSize:10,fontWeight:700,color:T.green}}>🟢 License Active</span>
            <span style={{background:T.amberBg,border:`1px solid ${T.amberBd}`,borderRadius:99,padding:"3px 10px",fontSize:10,fontWeight:700,color:T.amber}}>⏱ {renewal}d to Renewal</span>
          </div>
          {/* Role switcher */}
          <div style={{position:"relative"}}>
            <button onClick={()=>setShowRoles(!showRoles)} style={{
              background:curr.color,color:"#fff",border:"none",borderRadius:7,
              padding:"6px 14px",cursor:"pointer",fontSize:12,fontWeight:700,
              display:"flex",alignItems:"center",gap:6
            }}>
              {curr.icon} {curr.label} ▾
            </button>
            {showRoles&&(
              <div style={{position:"absolute",right:0,top:"calc(100% + 8px)",background:T.panel,border:`1px solid ${T.border}`,borderRadius:10,boxShadow:"0 8px 32px rgba(0,0,0,.12)",overflow:"hidden",minWidth:260,zIndex:400}}>
                {ROLES.map(r=>(
                  <button key={r.id} onClick={()=>{setRole(r.id);setShowRoles(false);}} style={{
                    display:"flex",alignItems:"center",gap:10,width:"100%",
                    background:role===r.id?`${r.color}12`:"transparent",
                    border:"none",padding:"10px 16px",cursor:"pointer",
                    borderLeft:`3px solid ${role===r.id?r.color:"transparent"}`,
                    textAlign:"left"
                  }}>
                    <span style={{fontSize:18}}>{r.icon}</span>
                    <div>
                      <div style={{fontSize:13,fontWeight:700,color:T.text}}>{r.label}</div>
                      <div style={{fontSize:11,color:T.textSoft}}>{r.desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Role color banner */}
      <div style={{background:curr.color,padding:"7px 24px"}}>
        <div style={{maxWidth:1400,margin:"0 auto",fontSize:12,fontWeight:700,color:"rgba(255,255,255,.85)"}}>
          {curr.icon} {curr.label} — {curr.desc}
        </div>
      </div>

      {/* Content */}
      <div style={{maxWidth:1400,margin:"0 auto",padding:"20px 24px"}}>
        {dbError&&<div style={{background:T.amberBg,border:`1px solid ${T.amberBd}`,borderRadius:8,padding:"10px 14px",marginBottom:14,fontSize:12,color:T.amber}}>⚠ Using fallback data: {dbError}</div>}
        {role==="admin"&&<>
          {/* KPI Row — HELC only */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:10,marginBottom:20}}>
            <Kpi label="Total Enrolled" val={helcParts.length} icon="👥" color={T.teal} sub="HELC only"/>
            <Kpi label="Active" val={active} color={T.blue}/>
            <Kpi label="Completed" val={completed} color={T.green}/>
            <Kpi label="LOA" val={loa} color={T.purple}/>
            <Kpi label="At-Risk SAP" val={atRisk} alert={atRisk>0} icon="⚠"/>
            <Kpi label="Missing Req Docs" val={missingRequiredDocs} alert={missingRequiredDocs>0} icon="📁" sub="HELC Sec 5"/>
            <Kpi label="HELC Gaps" val={critGaps} alert={critGaps>0} sub="critical" icon="🚨"/>
            <Kpi label="Renewal In" val={`${renewal}d`} color={T.amber} sub="Due Dec 31, 2026"/>
          </div>
          <SnapKpiBanner snapParts={snapParts}/>
          <div style={{marginBottom:16}}>
            <TabBar tabs={navTabs} active={tab} onChange={setTab}/>
          </div>
          {tab==="participants"&&<ParticipantsTab participants={participants} onEdit={setEditTarget} onAdd={()=>setShowAdd(true)} addAudit={addAudit} cohorts={cohorts}/>}
          {tab==="cohorts"&&<CohortManagementTab cohorts={cohorts} setCohorts={setCohorts} participants={participants} setParticipants={setParticipants} addAudit={addAudit} onCreateCohort={onCreateCohort} onAddToCohort={onAddToCohort} onRemoveFromCohort={onRemoveFromCohort} onUpdateCohortStatus={onUpdateCohortStatus}/>}
          {tab==="attendance"&&<AttendanceTab attendance={attendance} participants={participants} onUpdate={handleAttUpdate} addAudit={addAudit} cohorts={cohorts}/>}
          {tab==="compliance"&&<ComplianceTab participants={participants}/>}
          {tab==="audit"&&<AuditTab log={auditLog}/>}
        </>}

        {role==="student"&&<StudentDashboard participants={participants}/>}
        {role==="board"&&<BoardDashboard participants={participants}/>}
      </div>

      {/* Footer */}
      <div style={{borderTop:`1px solid ${T.border}`,padding:"10px 24px",marginTop:20}}>
        <div style={{maxWidth:1400,margin:"0 auto",display:"flex",justifyContent:"space-between",fontSize:11,color:T.textSoft,flexWrap:"wrap",gap:6}}>
          <span>Community Tech LLC · 1112 11th St NW Suite 2, Washington DC 20001 · communitytechnet.com</span>
          <span>HELC Provisional: Feb 24, 2026–Feb 28, 2027 · PostgreSQL V1.5 · Platform V5.0</span>
        </div>
      </div>

      {/* Overlays */}
      {editTarget&&<ParticipantDrawer participant={editTarget} onSave={handleSave} onClose={()=>setEditTarget(null)} addAudit={addAudit} cohorts={cohorts} attendance={attendance}/>}
      {showAdd&&<AddParticipantModal onAdd={handleAdd} onClose={()=>setShowAdd(false)} cohorts={cohorts}/>}
    </div>
  );
}
