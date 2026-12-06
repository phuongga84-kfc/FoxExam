import {useEffect,useRef,useState} from "react";
import {practiceFeedback} from "../../../backend/src/services/grading";
import axios from "axios";
import {Link,useNavigate} from "react-router-dom";
import {api,cache,message,useData} from "../services/api";
import {AnswerInput,complete} from "./AnswerInput";
import {Logo,State} from "./ui";
import {questionPosition} from "./sections";
import type {Answer,Run,Result} from "../types";
export function PracticeRoom({run}:{run:Run}){
 const nav=useNavigate(),path="/attempts/"+run._id,result="/result/"+run._id;
 const review=run.status==="submitted"&&new URLSearchParams(location.search).has("review")&&!!run.retryWrong;
 const history=useData<Result>(path+"/result",review&&!run.reviewIndices);
 const indices=review?(run.reviewIndices??history.data?.reviewIndices??[]):run.questions.map((_,i)=>i);
 const [cursor,setCursor]=useState(review?(run.reviewIndex??0):run.practiceIndex),index=indices[cursor],q=run.questions[index];
 const [answer,setAnswer]=useState<Answer>(()=>review?[]:run.answers[index]??[]),[busy,wait]=useState(false),[error,report]=useState("");
 const [feedback,show]=useState<{correct:boolean;key:string[];explanation:string}|null>(review?null:run.feedback??null);
 const [time,tick]=useState(Date.now());
 const remaining=Math.max(0,Math.ceil((Date.parse(run.deadline)-time)/1000));
 useEffect(()=>{if(review)return;if(run.status==="submitted"){nav(result,{replace:true});return;}
 const t=setInterval(()=>tick(Date.now()),500);return ()=>clearInterval(t)},[review,run.status,nav,result]);
 useEffect(()=>{if(review||remaining||run.status==="submitted")return;let active=true;
 const finish=()=>api.post(path+"/submit").then(()=>{if(active)nav(result,{replace:true})}).catch(e=>report(message(e)));
 void finish();const t=setInterval(finish,5000);return()=>{active=false;clearInterval(t)}},[review,remaining===0,path,result,nav,run.status]);
 const first=useRef<{index:number;answer:Answer;saved:boolean;pending?:Promise<void>}|null>(null);
 function failed(e:unknown){
   if(axios.isAxiosError(e)&&e.response?.status===409){location.reload();return;}
   report(message(e));
 }
 function persist(record:NonNullable<typeof first.current>){
   if(record.saved)return Promise.resolve();
   return record.pending??=api.post(path+"/practice",{index:record.index,action:"check",answer:record.answer})
     .then(()=>{record.saved=true}).finally(()=>{record.pending=undefined});
 }
 async function act(action:"check"|"skip"|"next"){
 if(!review && Date.now()>=Date.parse(run.deadline))return;
 if(action==="check" && q.grading){
   show(practiceFeedback({...q,...q.grading},answer));
   if(!review && !run.checked.includes(index) && !first.current){
     first.current={index,answer,saved:false};
     void persist(first.current).catch(failed);
   }
   return;
 }
 wait(true);report("");try{
 if(action==="check"){const r=await api.post(path+"/practice",{index,action,answer});show(r.data);}
 else {if(first.current)await persist(first.current);
 await api.post(path+"/practice",{index,action});if(cursor+1>=indices.length){await cache.invalidateQueries({queryKey:[path]});nav(result,{replace:true});return;}
 first.current=null;setCursor(cursor+1);setAnswer(run.questions[indices[cursor+1]].type==="short"?"":[]);show(null);}
 }catch(e){failed(e)}finally{wait(false)}
 }
 if(review&&!run.reviewIndices&&!history.data)return <State loading={history.isLoading} error={history.error}/>;
 if(!q)return <Link to={result}>Xem kết quả</Link>;
 return <main className="exam-room"><header className="exam-toolbar"><div className="exam-toolbar-inner"><Logo/><strong>{run.name}</strong>{!review&&<time className="exam-clock" data-urgent={remaining<300}>{Math.floor(remaining/60)}:{String(remaining%60).padStart(2,"0")}</time>}</div></header>
 <div className="practice-body"><small>{review?"Ôn lại câu sai":"Luyện tập"} · {run.title}</small><progress max={indices.length} value={cursor+1} aria-label="Tiến độ luyện tập"/>
 <section className="exam-question"><small>{questionPosition(run,index).heading}</small><header><strong>Câu {questionPosition(run,index).number}</strong><span>{cursor+1} / {indices.length}</span></header><h2>{q.text}</h2>
 <AnswerInput q={q} n={index} answer={answer} disabled={busy||!!feedback} onChange={setAnswer}/></section>
 {feedback&&<section role="status" className="panel"><h2>{feedback.correct?"Chính xác!":"Chưa chính xác"}</h2><p>Đáp án: {feedback.key.join(" · ")}</p><p>{feedback.explanation}</p></section>}
 {error&&<p role="alert">{error}</p>}
 <div className="actions">{!feedback?<><button disabled={busy} onClick={()=>act("skip")}>Bỏ qua</button><button className="primary" disabled={busy||!complete(q,answer)} onClick={()=>act("check")}>Kiểm tra</button></>:<>{!feedback.correct&&<button disabled={busy} onClick={()=>{show(null);setAnswer(q.type==="short"?"":[])}}>Thử lại</button>}<button className="primary" disabled={busy} onClick={()=>act("next")}>{cursor+1===indices.length?"Hoàn thành":"Câu tiếp theo"}</button></>}</div></div></main>
}