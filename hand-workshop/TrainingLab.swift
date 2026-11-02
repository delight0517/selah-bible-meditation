import SwiftUI
import AppKit
import AVKit
import CryptoKit
import JavaScriptCore
import Combine
import HotSwiftUI

// Video and landmarks share the same monotonic clock; audio is never captured.
final class TrainingMovie {
    private var writer:AVAssetWriter?
    private var input:AVAssetWriterInput?
    private var adaptor:AVAssetWriterInputPixelBufferAdaptor?
    let url:URL
    let epoch:Double
    private(set) var failure:String?
    private(set) var written=0
    private(set) var dropped=0
    private(set) var width=0
    private(set) var height=0
    init(url:URL,epoch:Double){self.url=url;self.epoch=epoch}
    func append(_ pixel:CVPixelBuffer,at:Double){
        guard failure == nil,at>=epoch else{return}
        do {
            if writer == nil {
                width=CVPixelBufferGetWidth(pixel);height=CVPixelBufferGetHeight(pixel)
                let w=try AVAssetWriter(outputURL:url,fileType:.mov)
                let i=AVAssetWriterInput(mediaType:.video,outputSettings:[AVVideoCodecKey:AVVideoCodecType.h264,AVVideoWidthKey:CVPixelBufferGetWidth(pixel),AVVideoHeightKey:CVPixelBufferGetHeight(pixel),AVVideoCompressionPropertiesKey:[AVVideoAverageBitRateKey:2000000]])
                i.expectsMediaDataInRealTime=true
                let a=AVAssetWriterInputPixelBufferAdaptor(assetWriterInput:i,sourcePixelBufferAttributes:nil)
                guard w.canAdd(i) else{throw NSError(domain:"TrainingMovie",code:1,userInfo:[NSLocalizedDescriptionKey:"영상 입력을 만들 수 없습니다"])}
                w.add(i);guard w.startWriting() else{throw w.error ?? NSError(domain:"TrainingMovie",code:2)}
                w.startSession(atSourceTime:.zero);writer=w;input=i;adaptor=a
            }
            guard input?.isReadyForMoreMediaData == true else{dropped+=1;return}
            if adaptor?.append(pixel,withPresentationTime:CMTime(seconds:(at-epoch)/1000,preferredTimescale:60000)) == true {written+=1}
            else{throw writer?.error ?? NSError(domain:"TrainingMovie",code:3)}
        }catch{failure=error.localizedDescription}
    }
    func finish(_ completion:@escaping(String?)->Void){
        guard let w=writer else{completion(failure ?? "녹화된 프레임 없음");return}
        guard w.status == .writing else{completion(failure ?? w.error?.localizedDescription ?? "녹화 실패");return}
        input?.markAsFinished();w.finishWriting{completion(self.failure ?? w.error?.localizedDescription)}
    }
}

struct TrainingLabel:Codable,Identifiable {let id:UUID;let at:Double;let action:String}
struct ResearchCoachMessage:Identifiable {let id=UUID();let isAssistant:Bool;let text:String}
private enum WorkshopPalette {
    private static func adaptive(_ light:NSColor,_ dark:NSColor)->Color{
        Color(nsColor:NSColor(name:nil,dynamicProvider:{appearance in
            appearance.bestMatch(from:[.aqua,.darkAqua]) == .darkAqua ? dark:light
        }))
    }
    static let canvas=adaptive(NSColor(red:0.96,green:0.95,blue:0.91,alpha:1),NSColor(red:0.085,green:0.105,blue:0.098,alpha:1))
    static let surface=adaptive(.white,NSColor(red:0.12,green:0.15,blue:0.135,alpha:1))
    static let ink=adaptive(NSColor(red:0.13,green:0.22,blue:0.19,alpha:1),NSColor(red:0.87,green:0.91,blue:0.88,alpha:1))
    static let muted=adaptive(NSColor(red:0.38,green:0.43,blue:0.40,alpha:1),NSColor(red:0.67,green:0.73,blue:0.69,alpha:1))
    static let forest=adaptive(NSColor(red:0.13,green:0.34,blue:0.28,alpha:1),NSColor(red:0.67,green:0.83,blue:0.73,alpha:1))
    static let accent=adaptive(NSColor(red:0.13,green:0.34,blue:0.28,alpha:1),NSColor(red:0.17,green:0.43,blue:0.34,alpha:1))
    static let sage=adaptive(NSColor(red:0.88,green:0.93,blue:0.88,alpha:1),NSColor(red:0.16,green:0.23,blue:0.19,alpha:1))
    static let gold=adaptive(NSColor(red:0.70,green:0.48,blue:0.18,alpha:1),NSColor(red:0.91,green:0.70,blue:0.36,alpha:1))
    static let line=adaptive(NSColor(red:0.84,green:0.86,blue:0.81,alpha:1),NSColor(red:0.28,green:0.34,blue:0.30,alpha:1))
}
private func workshopColorScheme(_ mode:String)->ColorScheme?{
    switch mode{case "light":return .light;case "dark":return .dark;default:return nil}
}
struct ResearchCoachSummary {
    let sessions:Int
    let counts:[String:Int]
    let misses:[String:Int]
    var totalLabels:Int{counts.values.reduce(0,+)}
    static func intent(_ text:String)->String?{
        let q=text.lowercased().replacingOccurrences(of:" ",with:"")
        if ["완료","끝났","저장했","끝냈"].contains(where:{q.contains($0)}){return "finish"}
        if ["시작","진행할게","진행해"].contains(where:{q.contains($0)}){return "start"}
        return nil
    }
    var nextAction:String?{["next","previous","scrollUp","scrollDown","brighter","darker","zoomIn","zoomOut"].sorted{let a=misses[$0,default:0],b=misses[$1,default:0];return a==b ? counts[$0,default:0]<counts[$1,default:0]:a>b}.first}
    var instruction:String{
        guard sessions>0,totalLabels>0,let action=nextAction else{return "저장된 라벨 연구가 아직 없습니다. 먼저 훈련 세션을 저장하면 다음 과제를 제안할게요."}
        return "저장 세션 \(sessions)개 · 정답 라벨 \(totalLabels)개 · 홀드아웃 누락 최다: \(actionNames[action] ?? action) \(misses[action,default:0])회 / 라벨 \(counts[action,default:0])개. 다음 과제: \(actionNames[action] ?? action) 새 동작 20회 — 느리게 7, 보통 7, 빠르게 6회. 매번 손을 숨겨 재설정한 뒤 반복하세요."
    }
    func answer(_ question:String)->String{
        let q=question.lowercased()
        if q.contains("왜") || q.contains("실패") || q.contains("약") || q.contains("정확") {
            let weak=misses.filter{$0.value>0}.sorted{$0.value == $1.value ? counts[$0.key,default:0]<counts[$1.key,default:0]:$0.value>$1.value}.prefix(3).map{"\(actionNames[$0.key] ?? $0.key) 누락 \($0.value)회"}.joined(separator:" · ")
            return sessions==0 ? instruction:"\(sessions)개 세션의 홀드아웃 보고서를 읽었어요. \(weak.isEmpty ? "기록된 누락이 없습니다.":weak). 같은 녹화 안의 점수는 새 영상 성능을 보증하지 않으니 추천 동작을 새 세션에서 검증해 주세요."
        }
        if q.contains("기록") || q.contains("데이터") || q.contains("세션"){return "이 Mac의 세션 \(sessions)개와 정답 라벨 \(totalLabels)개를 읽었어요. 각 session.json과 auto-training/report.json을 확인했습니다. 영상·관절 데이터는 외부로 보내지 않았어요."}
        return instruction+" 저는 현재 저장 보고서 기반 로컬 코치이며 GPT 서비스에는 연결되어 있지 않아요."
    }
    static func sha256(_ data:Data)->String{SHA256.hash(data:data).map{String(format:"%02x",$0)}.joined()}
    static func staleSessions(from workspace:URL)->[URL]{
        let root=workspace.appendingPathComponent("training/sessions")
        guard let folders=try? FileManager.default.contentsOfDirectory(at:root,includingPropertiesForKeys:nil) else{return []}
        return folders.filter{folder in
            let sessionURL=folder.appendingPathComponent("session.json"),reportURL=folder.appendingPathComponent("auto-training/report.json")
            guard let sd=try? Data(contentsOf:sessionURL),sd.count<5_000_000,let session=try? JSONSerialization.jsonObject(with:sd) as? [String:Any],let labels=session["labels"] as? [[String:Any]],labels.count>=6 else{return false}
            guard let rd=try? Data(contentsOf:reportURL),rd.count<10_000_000,let report=try? JSONSerialization.jsonObject(with:rd) as? [String:Any] else{return true}
            return report["sourceSessionSha256"] as? String != sha256(sd) || report["behaviorComparisonVersion"] as? Int != 1
        }.map{$0.appendingPathComponent("session.json")}
    }
    static func load(from workspace:URL)->ResearchCoachSummary{
        var counts=[String:Int](),misses=[String:Int](),sessions=0
        let root=workspace.appendingPathComponent("training/sessions")
        guard let folders=try? FileManager.default.contentsOfDirectory(at:root,includingPropertiesForKeys:nil) else{return ResearchCoachSummary(sessions:0,counts:counts,misses:misses)}
        for folder in folders {
            let sessionURL=folder.appendingPathComponent("session.json"),reportURL=folder.appendingPathComponent("auto-training/report.json")
            guard let sd=try? Data(contentsOf:sessionURL),sd.count<5_000_000,let session=try? JSONSerialization.jsonObject(with:sd) as? [String:Any],let labels=session["labels"] as? [[String:Any]] else{continue}
            sessions+=1
            if let rd=try? Data(contentsOf:reportURL),rd.count<10_000_000,let report=try? JSONSerialization.jsonObject(with:rd) as? [String:Any],report["sourceSessionSha256"] as? String==sha256(sd){
                for (action,n) in report["labelCounts"] as? [String:Int] ?? [:]{counts[action,default:0]+=n}
                let held=report["heldoutLabelIndices"] as? [Int] ?? [],score=report["heldoutScore"] as? [String:Any] ?? [:]
                for i in score["missed"] as? [Int] ?? [] where held.indices.contains(i){let labelIndex=held[i];if labels.indices.contains(labelIndex),let action=labels[labelIndex]["action"] as? String{misses[action,default:0]+=1}}
            }else{for label in labels{if let action=label["action"] as? String{counts[action,default:0]+=1}}}
        }
        return ResearchCoachSummary(sessions:sessions,counts:counts,misses:misses)
    }
}
func recordTrainingLabel(_ labels:inout [TrainingLabel],at:Double,action:String,paused:Bool){
    let label=TrainingLabel(id:UUID(),at:at,action:action)
    if paused,let last=labels.last,abs(last.at-at)<1{labels[labels.count-1]=label}else{labels.append(label)}
}
let trainingSymbols=["next":"←","previous":"→","scrollUp":"↑","scrollDown":"↓","brighter":"☀︎+","darker":"☀︎−","zoomIn":"⊕","zoomOut":"⊖"]
func trainingKey(_ event:NSEvent)->String? {
    switch event.keyCode {case 123:return "next";case 124:return "previous";case 125:return "scrollDown";case 126:return "scrollUp";case 6:return "zoomIn";case 7:return "zoomOut";case 24,69:return "brighter";case 27,78:return "darker";default:break}
    switch event.charactersIgnoringModifiers?.lowercased(){case "+","=":return "brighter";case "-","_":return "darker";case "z":return "zoomIn";case "x":return "zoomOut";default:return nil}
}

final class TrainingLab:ObservableObject {
    let model:Workshop
    let player=AVPlayer()
    @Published var camera=false
    @Published var active=false
    @Published var finishing=false
    @Published var busy=false
    @Published var trainingPhase=""
    @Published var coachSummary=ResearchCoachSummary(sessions:0,counts:[:],misses:[:])
    @Published var coachQuestion=""
    @Published var coachMessages:[ResearchCoachMessage]=[]
    @Published var playing=false
    @Published var position=0.0
    @Published var duration=1.0
    @Published var rate=1.0
    @Published var labels:[TrainingLabel]=[]
    @Published var predictions:[[String:Any]]=[]
    @Published var score:[String:Any]=[:]
    @Published var report:[String:Any]=[:]
    @Published var message="영상 준비 중"
    @Published var folder:URL?
    @Published var inputHUD:String?
    @Published var inputPulse=0
    @Published var lastTruth="정답 입력 대기"
    @Published var lastPrediction="판정 대기"
    @Published var keyboardEnabled=true
    @Published var tolerance=450.0
    @Published var labelOffset=0.0
    @Published var aspect=720.0/1280.0
    private var metadata:[String:Any]=[:]
    private var frames:[[String:Any]]=[]
    private var cursor=0
    private var coverageEnd=0.0
    private var observer:Any?
    private var keyMonitor:Any?
    private var timer:Timer?
    private var observedURL:URL?
    private var capturedPredictions:[[String:Any]]=[]
    private var sampleLog:FileHandle?
    private var cameraEpoch=0.0
    private var subscription:AnyCancellable?
    private var scoreJS=JSContext()!
    private var selectedVideo:URL?
    private var settingsHistory:[[String:Any]]=[]
    private var researchQueueRunning=false
    private func addCoachMessage(_ text:String){coachMessages.append(ResearchCoachMessage(isAssistant:true,text:text))}
    private func hitRateText(_ metrics:[String:Any]?)->String?{
        guard let metrics=metrics,let rate=metrics["hitRate"] as? Double else{return nil}
        return "\(Int((rate*100).rounded()))% (\(metrics["hits"] as? Int ?? 0)/\(metrics["labels"] as? Int ?? 0))"
    }
    func behaviorComparisonText(_ report:[String:Any])->String{
        guard let comparison=report["behaviorComparison"] as? [String:Any],let rows=comparison["behaviors"] as? [[String:Any]],!rows.isEmpty else{return "행동별 홀드아웃을 만들 라벨이 부족합니다. 각 동작을 최소 2회씩 입력해야 전·후 비교가 가능합니다."}
        let baselineAvailable=comparison["baselineAvailable"] as? Bool == true
        return rows.map{row in
            let action=row["action"] as? String ?? ""
            let old=row["baseline"] as? [String:Any],new=row["candidate"] as? [String:Any]
            let before=hitRateText(old) ?? "검증 라벨 없음 · 오탐 \(old?["falsePositives"] as? Int ?? 0)"
            let after=hitRateText(new) ?? "검증 라벨 없음 · 오탐 \(new?["falsePositives"] as? Int ?? 0)"
            if baselineAvailable,let delta=row["deltaPoints"] as? Double{return "• \(actionNames[action] ?? action): \(before) → \(after) (\(String(format:"%+.0f",delta))%p)"}
            return "• \(actionNames[action] ?? action): \(baselineAvailable ? before+" → ":"")\(after)"
        }.joined(separator:"\n")
    }
    func researchResultText(_ result:[String:Any])->String{
        let comparison=result["behaviorComparison"] as? [String:Any] ?? [:]
        let candidate=comparison["candidateScore"] as? [String:Any] ?? [:]
        let baseline=comparison["baselineScore"] as? [String:Any]
        let rows=behaviorComparisonText(result)
        let before=baseline.map{String(format:"%.0f%%",($0["f1"] as? Double ?? 0)*100)} ?? "비교 기록 없음"
        let after=String(format:"%.0f%%",(candidate["f1"] as? Double ?? 0)*100)
        let labels=result["heldoutLabelIndices"] as? [Any] ?? []
        return "연구가 끝났어요. 저장된 손 관절 위치·관절 간 관계·시간에 따른 모션 특징으로 분석했어요. 영상 픽셀은 입력으로 쓰지 않았습니다.\n\n홀드아웃 전체 F1: 기존 판정 \(before) → 학습 후보 \(after) (평가 동작 \(labels.count)개)\n행동별 검증 적중률:\n\(rows)\n\n같은 녹화의 분리된 동작을 평가한 결과라 새 영상에서의 정확도 보장은 아니에요. 후보는 Selah에 자동 적용하지 않고 검증용으로 보관합니다.\n\n\(coachSummary.instruction)"
    }
    var videoMirrored:Bool{metadata["displayMirrored"] as? Bool ?? false}
    var failureRows:[[String:Any]]{(report["failures"] as? [[String:Any]] ?? [])+(report["extra"] as? [[String:Any]] ?? []).map{var r=$0;r["kind"]="extra";return r}}
    var labelTimingText:String?{
        guard let auto=report["autoTraining"] as? [String:Any],let timing=auto["labelMotionTiming"] as? [String:Any],let groups=timing["byFamily"] as? [String:[String:Any]],let other=groups["other"],let zoom=groups["zoom"],let otherMs=other["medianMs"] as? Double,let zoomMs=zoom["medianMs"] as? Double,let otherCount=other["count"] as? Int,let zoomCount=zoom["count"] as? Int else{return nil}
        return String(format:"정답 입력 전 관절 변화 신호 최고점 · 방향/밝기 %d회 %.0fms · 줌 %d회 %.0fms (진단값, 자동 보정에는 미사용)",otherCount,otherMs,zoomCount,zoomMs)
    }
    init(model:Workshop){
        self.model=model;player.isMuted=true
        if let code=try? String(contentsOf:workspace.appendingPathComponent("training-score.js"),encoding:.utf8){scoreJS.evaluateScript(code)}
        model.onTrainingSample={[weak self] in self?.sample($0)}
        observer=player.addPeriodicTimeObserver(forInterval:CMTime(seconds:1/30,preferredTimescale:600),queue:.main){[weak self] t in
            guard let self=self,!self.camera else{return}
            self.position=max(0,t.seconds*1000);if self.active{self.coverageEnd=max(self.coverageEnd,self.position)};self.processFrames(to:self.position)
            self.playing=self.player.rate != 0
            if self.active && self.position>=self.duration-30 {self.processFrames(to:self.duration);self.finishRound()}
        }
        timer=Timer.scheduledTimer(withTimeInterval:0.1,repeats:true){[weak self] _ in
            guard let self=self,self.camera,self.active else{return}
            self.position=ProcessInfo.processInfo.systemUptime*1000-self.cameraEpoch;self.duration=max(self.position,1000)
            if self.position>=300000 {self.finishRound()}
        }
        subscription=model.$running.dropFirst().receive(on:RunLoop.main).sink{[weak self] running in
            guard let self=self,self.camera else{return}
            if running && !self.active && !self.finishing {self.beginCameraRound()}
            if !running && self.active {self.finishRound()}
        }
        keyMonitor=NSEvent.addLocalMonitorForEvents(matching:.keyDown){[weak self] e in
            guard let self=self,self.keyboardEnabled,!e.isARepeat,NSApp.modalWindow == nil,NSApp.mainWindow?.attachedSheet == nil,NSApp.keyWindow != nil,!(NSApp.keyWindow?.firstResponder is NSTextView) else{return e}
            if e.modifierFlags.contains(.command) || (e.modifierFlags.contains(.control) && e.keyCode==1){if e.keyCode==1 || e.charactersIgnoringModifiers?.lowercased()=="s"{self.save();return nil};return e}
            if e.keyCode==49 {self.togglePlay();return nil}
            if e.keyCode==36 {self.active ? self.finishRound():self.startRound();return nil}
            if e.keyCode==51 {self.undo();return nil}
            if let action=trainingKey(e){self.label(action);return nil};return e
        }
        do {
            let d=try readJSON(workspace.appendingPathComponent("training/default.json"))
            guard let path=d["metadata"] as? String else{throw labError("준비된 영상이 없습니다")}
            try loadMetadata(URL(fileURLWithPath:path))
        }catch{message=error.localizedDescription}
        refreshResearchCoach()
        researchStaleSavedSessions()
    }
    func readJSON(_ url:URL)throws->[String:Any]{
        guard let d=try JSONSerialization.jsonObject(with:Data(contentsOf:url)) as? [String:Any] else{throw labError("기록 형식 오류")};return d
    }
    func labError(_ s:String)->NSError{NSError(domain:"SelahTraining",code:1,userInfo:[NSLocalizedDescriptionKey:s])}
    func loadMetadata(_ url:URL)throws{
        guard !active && !finishing else{throw labError("진행 중인 라운드를 먼저 저장·종료하세요")}
        let m=try readJSON(url)
        guard let video=m["video"] as? String,let cache=m["frames"] as? String,FileManager.default.fileExists(atPath:video) else{throw labError("원본 영상 또는 관절 기록을 찾을 수 없습니다")}
        let rows=try String(contentsOfFile:cache,encoding:.utf8).split(separator:"\n").map{line -> [String:Any] in
            guard let row=try JSONSerialization.jsonObject(with:Data(line.utf8)) as? [String:Any],let at=row["at"] as? Double,at.isFinite else{throw labError("관절 기록의 시간 형식 오류")};return row
        }
        guard rows.count<=20000,zip(rows,rows.dropFirst()).allSatisfy({($0.0["at"] as! Double)<($0.1["at"] as! Double)}) else{throw labError("관절 기록의 순서 또는 크기가 잘못됐습니다")}
        aspect=(m["width"] as? Double ?? 720)/max(1,m["height"] as? Double ?? 1280);model.inputAspect=aspect
        metadata=m;frames=rows;selectedVideo=URL(fileURLWithPath:video);duration=m["durationMs"] as? Double ?? 1000
        camera=false;observedURL=nil;player.replaceCurrentItem(with:AVPlayerItem(url:selectedVideo!));player.isMuted=true
        position=0;cursor=0;folder=nil;labels=[];predictions=[];report=[:];score=[:];lastTruth="정답 입력 대기";lastPrediction="판정 대기"
        model.resetReplay();message="\(selectedVideo!.lastPathComponent) · \(rows.count) 프레임 · Enter로 훈련 시작"
    }
    func startRound(){
        guard !active && !busy && !finishing else{return}
        if camera {model.backend="mediapipe";if model.running{beginCameraRound()}else{model.start()};return}
        guard selectedVideo != nil else{message="영상을 먼저 선택하세요";return}
        do{try createRound();try FileManager.default.copyItem(atPath:metadata["frames"] as! String,toPath:folder!.appendingPathComponent("frames.jsonl").path)
            let observed=folder!.appendingPathComponent("observed.jsonl");observedURL=observed;FileManager.default.createFile(atPath:observed.path,contents:nil);sampleLog=try FileHandle(forWritingTo:observed)
            model.resetReplay();cursor=0;position=0;active=true;save();player.seek(to:.zero,toleranceBefore:.zero,toleranceAfter:.zero){[weak self] _ in DispatchQueue.main.async{self?.player.playImmediately(atRate:Float(self?.rate ?? 1));self?.playing=true}}
        }catch{active=false;message=error.localizedDescription}
    }
    func createRound()throws{
        player.pause();playing=false;inputHUD=nil;coverageEnd=0;labels=[];predictions=[];capturedPredictions=[];report=[:];score=[:];settingsHistory=[];lastTruth="정답 입력 대기";lastPrediction="판정 대기"
        folder=workspace.appendingPathComponent("training/sessions/"+ISO8601DateFormatter().string(from:Date()).replacingOccurrences(of:":",with:"-")+"-"+UUID().uuidString.prefix(6))
        try FileManager.default.createDirectory(at:folder!,withIntermediateDirectories:true)
        model.settings["continuousRearm"]=1;model.settings["shapeGestures"]=1
        model.settings["rearmMs"]=model.settings["rearmMs"] ?? 450;model.settings["verticalGain"]=model.settings["verticalGain"] ?? 1;model.settings["pinchSpeedThreshold"]=model.settings["pinchSpeedThreshold"] ?? 200
        model.configure();settingsHistory.append(["at":0,"settings":model.settings])
        let snapshot=folder!.appendingPathComponent("engine/modules");try FileManager.default.createDirectory(at:snapshot,withIntermediateDirectories:true)
        for file in ["baseline.js","one-euro.js","engine.js","modules/gesture-detector.js"]{try FileManager.default.copyItem(at:workspace.appendingPathComponent(file),to:folder!.appendingPathComponent("engine/"+file))}
    }
    func beginCameraRound(){
        do {try createRound();cameraEpoch=ProcessInfo.processInfo.systemUptime*1000;position=0;duration=1000
            let u=folder!.appendingPathComponent("frames.jsonl");observedURL=u;FileManager.default.createFile(atPath:u.path,contents:nil);sampleLog=try FileHandle(forWritingTo:u)
            selectedVideo=folder!.appendingPathComponent("camera.mov");metadata=["video":selectedVideo!.path,"displayMirrored":true,"audio":"no audio recorded"]
            model.beginTrainingMovie(url:selectedVideo!,epoch:cameraEpoch);model.status="훈련 카메라 녹화 중 · 영상·관절 로컬 저장";active=true;save();message="카메라 훈련 녹화 중 · 최대 5분 · Enter로 저장·종료"
        }catch{message=error.localizedDescription;model.stop()}
    }
    func finishRound(completion:(()->Void)?=nil){
        guard active else{completion?();return}
        if camera{position=ProcessInfo.processInfo.systemUptime*1000-cameraEpoch;duration=position}
        player.pause();playing=false;active=false;updateScore();save()
        if !camera{do{try sampleLog?.close();sampleLog=nil}catch{message=error.localizedDescription}}
        if camera{
            finishing=true
            model.finishTrainingMovie{[weak self] receipt in
                guard let self=self else{completion?();return}
                self.metadata["movieReceipt"]=receipt;self.metadata["durationMs"]=self.position;self.metadata["width"]=receipt["width"];self.metadata["height"]=receipt["height"]
                do{try self.sampleLog?.synchronize();try self.sampleLog?.close();self.sampleLog=nil}catch{self.message=error.localizedDescription}
                self.finishing=false;self.save();self.model.stop()
                self.message=(receipt["error"] as? String).map{"녹화 오류: \($0) · 관절/정답은 보존"} ?? "녹화·정답 저장 완료 · 저장 세션 열기로 재생 가능"
                if receipt["error"] == nil { self.trainSavedSession(completion:completion) }
                else { completion?() }
            }
        }else{message="라운드 저장 완료 · 학습 및 검증 중";trainSavedSession(completion:completion)}
    }
    func sample(_ row:[String:Any]){
        if let r=row["result"] as? [String:Any],let a=r["action"] as? String,!a.isEmpty {lastPrediction=actionNames[a] ?? a}
        guard active else{return}
        var row=row
        if camera {row["at"]=(row["at"] as? Double ?? cameraEpoch)-cameraEpoch}
        do{var d=try JSONSerialization.data(withJSONObject:row);d.append(10);try sampleLog?.write(contentsOf:d)}catch{message="기록 저장 실패: \(error.localizedDescription)";finishRound();return}
        let at=row["at"] as? Double ?? position
        if let r=row["result"] as? [String:Any],let a=r["action"] as? String,!a.isEmpty {predictions.append(["at":at,"action":a]);capturedPredictions.append(["at":at,"action":a]);lastPrediction=actionNames[a] ?? a}
        updateScore()
    }
    func processFrames(to ms:Double){
        guard !camera else{return}
        if cursor>0 && (frames[cursor-1]["at"] as? Double ?? 0)>ms {model.resetReplay();cursor=0;predictions=[];if active{capturedPredictions=[]};lastPrediction="판정 대기"}
        while cursor<frames.count,(frames[cursor]["at"] as? Double ?? 0)<=ms{
            let f=frames[cursor];cursor+=1;model.consumeReplay(f)
        }
    }
    func label(_ action:String){
        guard active else{message="Enter로 라운드를 시작한 뒤 정답 키를 누르세요";return}
        let at=camera ? ProcessInfo.processInfo.systemUptime*1000-cameraEpoch:player.currentTime().seconds*1000
        recordTrainingLabel(&labels,at:at,action:action,paused:!camera && !playing);inputHUD=action;inputPulse+=1;dismissInputLater();lastTruth=actionNames[action] ?? action;save();updateScore()
    }
    func undo(){guard !labels.isEmpty else{return};labels.removeLast();lastTruth=labels.last.map{actionNames[$0.action] ?? $0.action} ?? "정답 입력 대기";save();updateScore()}
    func updateScore(){
        guard !labels.isEmpty else{score=[:];return}
        let ls=labels.map{["at":$0.at,"action":$0.action] as [String:Any]}
        guard let data=try? JSONSerialization.data(withJSONObject:["labels":ls,"predictions":predictions,"tolerance":tolerance,"now":active ? position:duration+1000,"offset":labelOffset]),let json=String(data:data,encoding:.utf8),let out=scoreJS.evaluateScript("JSON.stringify((v=>trainingScore(v.labels,v.predictions,v.tolerance,v.now,v.offset))(\(json)))")?.toString(),let d=out.data(using:.utf8),let s=try? JSONSerialization.jsonObject(with:d) as? [String:Any] else{return};score=s
    }
    func save(){
        guard let folder=folder else{message="라운드를 시작하면 정답과 기록이 자동 저장됩니다";return}
        do{
            let ls=try JSONSerialization.jsonObject(with:JSONEncoder().encode(labels))
            var d=metadata;d["schemaVersion"]=1;d["video"]=selectedVideo?.path;d["frames"]=folder.appendingPathComponent("frames.jsonl").path;d["durationMs"]=duration;d["labels"]=ls;d["predictions"]=capturedPredictions;d["replayPredictions"]=predictions;d["observedFrames"]=observedURL?.path;d["settings"]=model.settings;d["settingsHistory"]=settingsHistory;d["toleranceMs"]=tolerance;d["labelOffsetMs"]=labelOffset;d["engineSnapshot"]=folder.appendingPathComponent("engine").path;d["coverageEndMs"]=camera ? position:coverageEnd;d["state"]=active ? "recording":"saved";d["savedAt"]=ISO8601DateFormatter().string(from:Date())
            try JSONSerialization.data(withJSONObject:d,options:[.prettyPrinted,.sortedKeys]).write(to:folder.appendingPathComponent("session.json"),options:.atomic)
            try sampleLog?.synchronize()
        }catch{message="저장 실패: \(error.localizedDescription)"}
    }
    func refreshResearchCoach(){
        coachSummary=ResearchCoachSummary.load(from:workspace)
        if coachMessages.isEmpty{coachMessages=[ResearchCoachMessage(isAssistant:true,text:coachSummary.instruction)]}
    }
    func researchStaleSavedSessions(){
        guard !active && !finishing && !busy && !researchQueueRunning else{return}
        let stale=ResearchCoachSummary.staleSessions(from:workspace);guard !stale.isEmpty else{return}
        researchQueueRunning=true;busy=true;trainingPhase="저장 세션 자동 재연구 중 · 0/\(stale.count)";message="세션 보고서와 원본 해시를 대조해 오래된 연구만 다시 계산합니다 · 로컬 처리"
        addCoachMessage("저장 세션 \(stale.count)개에서 오래된 연구 보고서를 찾아 손 관절·모션 값만 다시 계산하고 있어요. 기존 라벨과 녹화 데이터는 보존합니다.")
        DispatchQueue.global(qos:.userInitiated).async{
            var failures=[String]()
            for (index,url) in stale.enumerated(){
                let task=Process();task.executableURL=workspace.appendingPathComponent("runtime/bin/python")
                task.arguments=[workspace.appendingPathComponent("temporal-learning.py").path,"train",url.path,"--output",url.deletingLastPathComponent().appendingPathComponent("auto-training").path]
                task.standardOutput=FileHandle.nullDevice;let err=Pipe();task.standardError=err
                do{try task.run();let errorData=err.fileHandleForReading.readDataToEndOfFile();task.waitUntilExit();if task.terminationStatus != 0{failures.append("\(url.deletingLastPathComponent().lastPathComponent): \(String(data:errorData,encoding:.utf8) ?? "연구 실패")")}}
                catch{failures.append("\(url.deletingLastPathComponent().lastPathComponent): \(error.localizedDescription)")}
                DispatchQueue.main.async{self.trainingPhase="저장 세션 자동 재연구 중 · \(index+1)/\(stale.count)"}
            }
            DispatchQueue.main.async{
                self.researchQueueRunning=false;self.busy=false;self.refreshResearchCoach()
                if let folder=self.folder,let sessionData=try? Data(contentsOf:folder.appendingPathComponent("session.json")),let saved=try? self.readJSON(folder.appendingPathComponent("auto-training/report.json")),saved["sourceSessionSha256"] as? String==ResearchCoachSummary.sha256(sessionData),saved["behaviorComparisonVersion"] as? Int==1 {var current=self.report;current["autoTraining"]=saved;self.report=current;self.addCoachMessage(self.researchResultText(saved))}
                if failures.isEmpty{self.trainingPhase="저장 세션 자동 연구 완료 · \(self.coachSummary.sessions)개 세션";self.message="최신 보고서만 사용해 다음 동작 과제를 갱신했습니다";self.researchStaleSavedSessions()}
                else{self.trainingPhase="일부 저장 세션 연구 실패";self.message=failures.joined(separator:" · ")}
            }
        }
    }
    func askResearchCoach(){
        let q=coachQuestion.trimmingCharacters(in:.whitespacesAndNewlines);guard !q.isEmpty else{return}
        coachMessages.append(ResearchCoachMessage(isAssistant:false,text:q));coachQuestion=""
        switch ResearchCoachSummary.intent(q){
        case "start":addCoachMessage("좋아요, 진행하세요! 훈련 시작 또는 카메라 녹화를 켜고 동작마다 정답 키를 입력해 주세요. 기록을 저장·종료하면 관절 위치와 모션 값으로 로컬 연구를 시작하고, 끝나면 행동별 기존 판정 대비 결과를 이 채팅에 남길게요.")
        case "finish":
            guard !active && !finishing else{addCoachMessage("아직 기록 중이에요. Enter로 라운드를 저장·종료하면 자동 연구가 시작됩니다. 종료된 뒤 다시 완료라고 보내 주세요.");return}
            guard folder != nil else{addCoachMessage("완료할 저장 세션을 먼저 열어 주세요. ‘저장 세션 열기’에서 session.json을 선택하면 관절·모션 데이터로 연구할 수 있어요.");return}
            if busy{addCoachMessage("확인했어요. 저장된 관절·모션 데이터를 이미 분석 중이에요. 진행 상태가 바뀌면 행동별 비교 결과를 이 채팅에 이어서 보여드릴게요.");return}
            if let result=report["autoTraining"] as? [String:Any],let folder=folder,let data=try? Data(contentsOf:folder.appendingPathComponent("session.json")),ResearchCoachSummary.sha256(data)==(result["sourceSessionSha256"] as? String){addCoachMessage(researchResultText(result));return}
            addCoachMessage("진행 완료 확인! 지금 저장된 정답과 손 관절·모션 값을 학습·검증하고 있어요. 영상 픽셀은 분석에 넣지 않습니다.")
            trainSavedSession()
        default:coachMessages.append(ResearchCoachMessage(isAssistant:true,text:coachSummary.answer(q)))
        }
    }
    func dismissInputLater(){
        let pulse=inputPulse
        DispatchQueue.main.asyncAfter(deadline:.now()+1.4){[weak self] in
            guard let self=self,self.inputPulse==pulse,self.camera || self.playing else{return}
            self.inputHUD=nil
        }
    }
    func togglePlay(){
        guard !camera else{return}
        if !active && folder==nil{startRound();return}
        if playing{player.pause();position=max(0,player.currentTime().seconds*1000);playing=false;processFrames(to:position);save()}
        else{player.playImmediately(atRate:Float(rate));playing=true;dismissInputLater()}
    }
    func seek(_ ms:Double){guard !camera else{return};player.pause();playing=false;position=max(0,min(ms,duration));player.seek(to:CMTime(seconds:position/1000,preferredTimescale:600),toleranceBefore:.zero,toleranceAfter:.zero);processFrames(to:position)}
    func setCamera(_ value:Bool){guard !active && !finishing else{return};player.pause();playing=false;model.stop();camera=value;message=value ? "Enter로 카메라 녹화 시작 · 소리 없이 로컬 저장":"Enter로 영상 훈련 시작"}
    func importVideo(){
        guard !active && !busy && !finishing else{return}
        let p=NSOpenPanel();p.allowedContentTypes=[.movie];p.allowsMultipleSelection=false
        guard p.runModal() == .OK,let u=p.url else{return};busy=true;message="손 관절 추출 중 · 원본 영상은 복사하지 않습니다"
        DispatchQueue.global(qos:.userInitiated).async{
            let task=Process();task.executableURL=workspace.appendingPathComponent("runtime/bin/python");task.arguments=[workspace.appendingPathComponent("prepare-training.py").path,u.path]
            let err=Pipe();task.standardError=err;task.standardOutput=FileHandle.nullDevice
            do{try task.run();let e=err.fileHandleForReading.readDataToEndOfFile();task.waitUntilExit();if task.terminationStatus != 0{throw self.labError(String(data:e,encoding:.utf8) ?? "관절 추출 실패")}
                DispatchQueue.main.async{self.busy=false;do{let d=try self.readJSON(workspace.appendingPathComponent("training/default.json"));try self.loadMetadata(URL(fileURLWithPath:d["metadata"] as! String))}catch{self.message=error.localizedDescription}}
            }catch{DispatchQueue.main.async{self.busy=false;self.message=error.localizedDescription}}
        }
    }
    func openSession(){
        guard !active && !finishing else{return};let p=NSOpenPanel();p.allowedContentTypes=[.json];p.directoryURL=workspace.appendingPathComponent("training/sessions")
        guard p.runModal() == .OK,let u=p.url else{return}
        do{let d=try readJSON(u);try loadMetadata(u);folder=u.deletingLastPathComponent();observedURL=(d["observedFrames"] as? String).map{URL(fileURLWithPath:$0)};labels=try JSONDecoder().decode([TrainingLabel].self,from:JSONSerialization.data(withJSONObject:d["labels"] ?? []));if let s=d["settings"] as? [String:Double]{model.settings=s;model.configure()};tolerance=d["toleranceMs"] as? Double ?? 450;labelOffset=d["labelOffsetMs"] as? Double ?? 0;capturedPredictions=d["predictions"] as? [[String:Any]] ?? [];predictions=d["replayPredictions"] as? [[String:Any]] ?? capturedPredictions;lastTruth=labels.last.map{actionNames[$0.action] ?? $0.action} ?? "정답 입력 대기";lastPrediction=predictions.last.flatMap{$0["action"] as? String}.map{actionNames[$0] ?? $0} ?? "판정 대기";settingsHistory=d["settingsHistory"] as? [[String:Any]] ?? [];coverageEnd=d["coverageEndMs"] as? Double ?? duration;updateScore();refreshResearchCoach()
            let autoReport=folder!.appendingPathComponent("auto-training/report.json")
            if let savedReport=try? readJSON(autoReport),savedReport["sourceSessionSha256"] as? String==ResearchCoachSummary.sha256(try Data(contentsOf:u)),savedReport["behaviorComparisonVersion"] as? Int==1 {var saved=report;saved["autoTraining"]=savedReport;report=saved;trainingPhase="3/3 · 저장된 자동 학습 결과 · Selah 적용 보류";message="저장된 학습 결과를 불러왔습니다 · 검증 전에는 기존 판정기를 유지합니다"}
            else{message="저장 세션 열림 · 관절/모션 기반 자동 연구를 시작합니다";trainSavedSession()}
        }catch{message=error.localizedDescription}
    }
    func analyze(calibrate:Bool=false){
        guard !active && !finishing,!busy,let folder=folder else{message="Enter로 라운드를 종료·저장한 뒤 분석하세요";return}
        save();busy=true;message=calibrate ? "앞 구간으로 수치 탐색 · 뒤 구간으로 검증 중":"현재 판정 코드로 정답과 재생 비교 중"
        DispatchQueue.global(qos:.userInitiated).async{
            let task=Process();task.executableURL=URL(fileURLWithPath:FileManager.default.isExecutableFile(atPath:"/opt/homebrew/bin/node") ? "/opt/homebrew/bin/node":"/usr/local/bin/node");task.arguments=[workspace.appendingPathComponent("training-evaluate.cjs").path,folder.appendingPathComponent("session.json").path,"--current-engine"]+(calibrate ? ["--calibrate"]:[])
            task.standardOutput=FileHandle.nullDevice;let err=Pipe();task.standardError=err
            do{try task.run();let e=err.fileHandleForReading.readDataToEndOfFile();task.waitUntilExit();guard task.terminationStatus==0 else{throw self.labError(String(data:e,encoding:.utf8) ?? "분석 실패")}
                let r=try self.readJSON(folder.appendingPathComponent(calibrate ? "calibration.json":"evaluation.json"))
                DispatchQueue.main.async{self.busy=false;self.report=r;self.score=r["score"] as? [String:Any] ?? [:];self.predictions=r["predictions"] as? [[String:Any]] ?? [];self.message=self.labels.isEmpty ? "정답 없음 · 정확도를 계산하지 않았습니다":"비교 완료 · 실패 항목을 누르면 해당 구간으로 이동합니다"
                    if let c=r["calibration"] as? [String:Any],let b=c["baselineHoldout"] as? [String:Any],let n=c["candidateHoldout"] as? [String:Any]{self.message=String(format:"보정 검증 구간 F1 %.0f%% → %.0f%% · %@ · 다른 영상에서도 검증 필요",(b["f1"] as? Double ?? 0)*100,(n["f1"] as? Double ?? 0)*100,c["mayApply"] as? Bool==true ? "적용 가능":"기존 설정 유지")}}
            }catch{DispatchQueue.main.async{self.busy=false;self.message=error.localizedDescription}}
        }
    }
    private func trainSavedSession(completion:(()->Void)?=nil){
        guard !busy else{return}
        guard let folder=folder else{trainingPhase="학습 대기 · 저장 세션을 열어 주세요";completion?();return}
        guard labels.count>=6 else{trainingPhase="학습 대기 · 정답 6개 이상 필요";addCoachMessage("이번 세션에는 정답 라벨이 \(labels.count)개 있어요. 비교 학습에는 최소 6개가 필요합니다. 저장된 라벨과 관절 기록은 그대로 보존했어요. \(coachSummary.instruction)");refreshResearchCoach();researchStaleSavedSessions();completion?();return}
        save();busy=true;trainingPhase="2/3 · 손 관절 패턴 학습 및 홀드아웃 검증 중";message="저장된 21개 손 관절 좌표와 모션 특징만 분석합니다 · 영상 픽셀 사용 안 함"
        addCoachMessage("연구 시작 · 정답 라벨 \(labels.count)개를 기준으로 관절 좌표, 관절 사이 상대 위치, 시간에 따른 변화를 계산 중입니다. 영상 파일의 픽셀은 읽지 않아요.")
        let output=folder.appendingPathComponent("auto-training")
        DispatchQueue.global(qos:.userInitiated).async{
            let task=Process();task.executableURL=workspace.appendingPathComponent("runtime/bin/python")
            task.arguments=[workspace.appendingPathComponent("temporal-learning.py").path,"train",folder.appendingPathComponent("session.json").path,"--output",output.path]
            task.standardOutput=FileHandle.nullDevice;let err=Pipe();task.standardError=err
            do{
                try task.run();let errorData=err.fileHandleForReading.readDataToEndOfFile();task.waitUntilExit()
                guard task.terminationStatus==0 else{throw self.labError(String(data:errorData,encoding:.utf8) ?? "자동 학습 실패")}
                let report=try self.readJSON(output.appendingPathComponent("report.json"))
                DispatchQueue.main.async{
                    self.busy=false;var saved=self.report;saved["autoTraining"]=report;self.report=saved;self.refreshResearchCoach()
                    let holdout=report["heldoutScore"] as? [String:Any] ?? [:]
                    let f1=(holdout["f1"] as? Double ?? 0)*100, tp=holdout["tp"] as? Int ?? 0, fp=holdout["fp"] as? Int ?? 0
                    self.trainingPhase=String(format:"3/3 · 학습·홀드아웃 검증 완료 · F1 %.0f%% · 오탐 %d · Selah 적용 보류",f1,fp)
                    self.message="검증 후보 저장됨 · 이 세션 홀드아웃 \(tp)/\(report["heldoutLabelIndices"].flatMap{$0 as? [Any]}?.count ?? 0) 적중 · 안전 검증과 Selah 판정기 연결 전까지 현재 판정기를 유지합니다"
                    self.addCoachMessage(self.researchResultText(report))
                    self.researchStaleSavedSessions()
                    completion?()
                }
            }catch{
                DispatchQueue.main.async{self.busy=false;self.trainingPhase="자동 학습 실패 · 기존 판정기 유지";self.message=error.localizedDescription;self.addCoachMessage("연구가 실패했어요. 저장 세션과 관절·정답 데이터는 보존했습니다. 기존 판정기는 그대로 유지합니다. 원인: \(error.localizedDescription)");completion?()}
            }
        }
    }
    func inspectFailure(_ row:[String:Any]){
        seek(max(0,(row["at"] as? Double ?? 0)-1000))
        let c=row["context"] as? [String:Any] ?? [:],f=c["fingerRotation"] as? [String:Any] ?? [:],s=c["shapeMetrics"] as? [String:Any] ?? [:]
        message="실패 당시: \(c["state"] ?? "") · \(c["reason"] ?? "") · "+String(format:"축 %.0f°/초 · 펼침 %.0f%%/초 · 핀치 %.0f%%/초 · 상세는 evaluation.json",f["velocity"] as? Double ?? 0,s["opennessSpeed"] as? Double ?? 0,s["pinchSpeed"] as? Double ?? 0)
    }
    func applyCalibration(){
        guard let c=report["calibration"] as? [String:Any],c["mayApply"] as? Bool==true,let s=c["settings"] as? [String:Double] else{message="검증 구간을 통과한 보정안이 없습니다";return}
        model.settings=s;settingsChanged();message="보정안 적용·저장 · 다른 영상에서도 검증해야 합니다"
    }
    func settingsChanged(){model.configure();settingsHistory.append(["at":position,"settings":model.settings]);save()}
    func shutdown(){player.pause();if let o=observer{player.removeTimeObserver(o);observer=nil};if let k=keyMonitor{NSEvent.removeMonitor(k);keyMonitor=nil};timer?.invalidate();subscription?.cancel();save()}
}

struct TrainingPlayer:NSViewRepresentable {
    let player:AVPlayer
    let mirrored:Bool
    final class View:NSView {
        let video=AVPlayerLayer()
        override init(frame:NSRect){super.init(frame:frame);wantsLayer=true;layer?.addSublayer(video);video.videoGravity = .resizeAspect}
        required init?(coder:NSCoder){fatalError()}
        override func layout(){super.layout();video.frame=bounds}
    }
    func makeNSView(context:Context)->View{View(frame:.zero)}
    func updateNSView(_ v:View,context:Context){v.video.player=player;v.video.setAffineTransform(CGAffineTransform(scaleX:mirrored ? -1:1,y:1))}
}

struct TrainingSkillHUD:View {
    @ObserveInjection var redraw
    let action:String
    let paused:Bool
    let size:Double
    @State private var appeared=false
    var body:some View {
        VStack(spacing:6){
            Text("정답 입력됨").font(.headline).foregroundStyle(.white)
            Text(trainingSymbols[action] ?? "✓").font(.system(size:size,weight:.black,design:.rounded)).foregroundStyle(.mint)
            Text(actionNames[action] ?? action).font(.system(size:30,weight:.bold)).foregroundStyle(.white)
            if paused{Text("이 장면에 저장됨 · 같은 위치에서 다시 누르면 수정").font(.caption).foregroundStyle(.white.opacity(0.85))}
        }.padding(.horizontal,32).padding(.vertical,22)
        .background(.black.opacity(0.78),in:RoundedRectangle(cornerRadius:24))
        .overlay(RoundedRectangle(cornerRadius:24).stroke(.mint,lineWidth:2))
        .shadow(color:.mint.opacity(0.6),radius:22)
        .scaleEffect(appeared ? 1:0.65).opacity(appeared ? 1:0)
        .onAppear{withAnimation(.spring(response:0.25,dampingFraction:0.6)){appeared=true}}
        .accessibilityElement(children:.combine).enableInjection()
    }
}

private struct CoachBubble:View {
    let message:ResearchCoachMessage
    var body:some View {
        HStack(alignment:.top,spacing:9){
            if message.isAssistant{Image(systemName:"sparkle").font(.system(size:13,weight:.semibold)).foregroundStyle(WorkshopPalette.forest).padding(.top,3)}else{Spacer(minLength:44)}
            Text(message.text).font(.system(size:14,weight:.regular,design:.rounded)).lineSpacing(4).fixedSize(horizontal:false,vertical:true).textSelection(.enabled)
                .foregroundStyle(message.isAssistant ? WorkshopPalette.ink:.white).padding(.horizontal,13).padding(.vertical,10)
                .frame(maxWidth:620,alignment:.leading).background(message.isAssistant ? WorkshopPalette.surface:WorkshopPalette.accent,in:RoundedRectangle(cornerRadius:15))
                .overlay(RoundedRectangle(cornerRadius:15).stroke(message.isAssistant ? WorkshopPalette.line:.clear,lineWidth:1))
            if message.isAssistant{Spacer(minLength:44)}
        }.frame(maxWidth:.infinity,alignment:message.isAssistant ? .leading:.trailing)
    }
}

private struct ResearchCoachSidebar:View {
    @ObservedObject var lab:TrainingLab
    @Binding var isOpen:Bool
    var body:some View {
        VStack(alignment:.leading,spacing:14){
            HStack(spacing:10){Image(systemName:"sparkles.rectangle.stack.fill").font(.system(size:18)).foregroundStyle(WorkshopPalette.gold);VStack(alignment:.leading,spacing:2){Text("연구 코치").font(.system(.headline,design:.rounded).weight(.bold)).foregroundStyle(WorkshopPalette.ink);Text("저장 세션을 읽고 다음 연습을 제안해요").font(.system(size:12,design:.rounded)).foregroundStyle(WorkshopPalette.muted)};Spacer();Button(action:{isOpen=false}){Image(systemName:"sidebar.right").font(.title3)}.buttonStyle(.plain).help("채팅 사이드바 닫기")}
            HStack(spacing:8){Label("세션 \(lab.coachSummary.sessions)",systemImage:"square.stack.3d.up");Label("정답 \(lab.coachSummary.totalLabels)",systemImage:"checkmark.circle")}.font(.system(size:12,design:.rounded)).foregroundStyle(WorkshopPalette.muted)
            Text("영상·관절 데이터 외부 전송 없음").font(.system(size:11,design:.rounded)).foregroundStyle(WorkshopPalette.muted)
            Text(lab.coachSummary.instruction).font(.system(size:14,weight:.semibold,design:.rounded)).lineSpacing(4).foregroundStyle(WorkshopPalette.forest).fixedSize(horizontal:false,vertical:true).padding(12).frame(maxWidth:.infinity,alignment:.leading).background(WorkshopPalette.sage,in:RoundedRectangle(cornerRadius:12))
            ScrollViewReader{proxy in
                ScrollView{
                    LazyVStack(alignment:.leading,spacing:10){ForEach(lab.coachMessages){m in CoachBubble(message:m).id(m.id)}}.padding(.vertical,3)
                }
                .onAppear{if let id=lab.coachMessages.last?.id{DispatchQueue.main.async{proxy.scrollTo(id,anchor:.bottom)}}}
                .onChange(of:lab.coachMessages.count){_ in if let id=lab.coachMessages.last?.id{withAnimation(.easeOut(duration:0.18)){proxy.scrollTo(id,anchor:.bottom)}}}
            }.frame(maxHeight:.infinity)
            HStack(spacing:8){
                TextField("질문 입력",text:$lab.coachQuestion).font(.system(size:14,design:.rounded)).textFieldStyle(.roundedBorder).onSubmit{lab.askResearchCoach()}
                Button(action:{lab.askResearchCoach()}){Image(systemName:"arrow.up.circle.fill").font(.title2)}.buttonStyle(.borderedProminent).tint(WorkshopPalette.accent).disabled(lab.coachQuestion.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty).help("메시지 보내기")
            }
        }.padding(16).frame(width:360).frame(maxHeight:.infinity,alignment:.topLeading).background(WorkshopPalette.surface,in:RoundedRectangle(cornerRadius:18)).overlay(RoundedRectangle(cornerRadius:18).stroke(WorkshopPalette.line,lineWidth:1)).shadow(color:WorkshopPalette.ink.opacity(0.05),radius:12,y:4).accessibilityIdentifier("research-coach-sidebar")
    }
}

private struct TrainingPhaseBanner:View {
    let phase:String
    let message:String
    let busy:Bool
    var body:some View {
        HStack(spacing:14){
            if busy{ProgressView().controlSize(.large)}
            VStack(alignment:.leading,spacing:5){Text(phase).font(.title3.bold()).foregroundStyle(.white).lineLimit(1);Text(message).font(.callout).foregroundStyle(.white.opacity(0.85)).lineLimit(1)}
            Spacer()
        }.padding(16).frame(maxWidth:.infinity,alignment:.leading).frame(height:78).background(WorkshopPalette.accent,in:RoundedRectangle(cornerRadius:14)).accessibilityElement(children:.combine).opacity(phase.isEmpty ? 0:1).accessibilityHidden(phase.isEmpty)
    }
}

struct TrainingScreen:View {
    @ObserveInjection var redraw
    @ObservedObject var lab:TrainingLab
    @ObservedObject var model:Workshop
    @Binding var coachOpen:Bool
    @AppStorage("selah.handWorkshop.appearance") private var appearanceMode="system"
    func setting(_ key:String,_ title:String,_ range:ClosedRange<Double>,_ fallback:Double)->some View{
        VStack(alignment:.leading){Text("\(title)  \(String(format:key=="verticalGain" ? "%.2f":"%.0f",model.settings[key] ?? fallback))").font(.caption)
            Slider(value:Binding(get:{model.settings[key] ?? fallback},set:{model.settings[key]=$0}),in:range,onEditingChanged:{editing in if !editing{lab.settingsChanged()}})}
    }
    var body:some View {
        HStack(alignment:.top,spacing:16){
        ScrollView{VStack(alignment:.leading,spacing:14){
            HStack{Text("SELAH").font(.system(.title2,design:.rounded).weight(.bold)).tracking(1.2).foregroundStyle(WorkshopPalette.forest);Text("손동작 스튜디오").font(.system(.title2,design:.rounded).weight(.semibold)).foregroundStyle(WorkshopPalette.ink);Spacer();Text("모양").font(.system(.caption,design:.rounded)).foregroundStyle(WorkshopPalette.muted);Picker("화면 모드",selection:$appearanceMode){Text("시스템").tag("system");Text("라이트").tag("light");Text("다크").tag("dark")}.pickerStyle(.segmented).frame(width:225).accessibilityLabel("화면 모드");Text("0.9.2 · 18").font(.system(.caption,design:.rounded)).foregroundStyle(WorkshopPalette.muted)}
            HStack{
                Button("영상 선택"){lab.importVideo()};Button("저장 세션 열기"){lab.openSession()}
                Toggle("실시간 카메라",isOn:Binding(get:{lab.camera},set:{lab.setCamera($0)})).toggleStyle(.switch).fixedSize()
                Toggle("학습형 실험",isOn:Binding(get:{(model.settings["learnedMode"] ?? 0)>0},set:{model.settings["learnedMode"]=$0 ? 1:0;lab.settingsChanged()})).toggleStyle(.switch).fixedSize()
                Spacer();Button(lab.active ? "라운드 저장·종료 ↵":"훈련 시작 ↵"){lab.active ? lab.finishRound():lab.startRound()}.buttonStyle(.borderedProminent).frame(width:176)
                Button("저장 ⌘S"){lab.save()}
            }.disabled(lab.busy || lab.finishing)
            HStack(spacing:16){
                VStack{
                    GeometryReader{g in
                        ZStack{
                            Color.black
                            if lab.camera{if let image=model.image{Image(nsImage:image).resizable().scaledToFit()}}else{TrainingPlayer(player:lab.player,mirrored:lab.videoMirrored)}
                            Canvas{ctx,size in
                                let aspect=lab.camera ? 16.0/9.0:lab.aspect
                                let w=min(size.width,size.height*aspect),h=w/aspect,ox=(size.width-w)/2,oy=(size.height-h)/2
                                for chain in connections {var p=Path();for (i,j) in chain.enumerated() where j<model.points.count{let q=model.points[j];let point=CGPoint(x:ox+q.x*w,y:oy+q.y*h);if i==0{p.move(to:point)}else{p.addLine(to:point)}};ctx.stroke(p,with:.color(.mint),lineWidth:2)}
                                for (i,p) in model.points.enumerated(){let q=CGPoint(x:ox+p.x*w,y:oy+p.y*h);ctx.fill(Path(ellipseIn:CGRect(x:q.x-3,y:q.y-3,width:6,height:6)),with:.color(.yellow));if [4,8,9,12].contains(i){ctx.draw(Text("\(i)").font(.caption2).foregroundColor(.white),at:CGPoint(x:q.x+9,y:q.y))}}
                            }.allowsHitTesting(false)
                            if let action=lab.inputHUD {
                                TrainingSkillHUD(action:action,paused:!lab.camera && !lab.playing,size:min(136,g.size.width*0.2)).id(lab.inputPulse).allowsHitTesting(false)
                            }
                            if !lab.camera && lab.active && !lab.playing {
                                VStack{Text("⏸ 일시정지 · 방향키로 정답 입력 · Space로 계속")
                                    .font(.headline.bold()).padding(12).background(.black.opacity(0.8),in:Capsule()).padding(16);Spacer()}.allowsHitTesting(false)
                            }
                        }.clipShape(RoundedRectangle(cornerRadius:12))
                    }.frame(minWidth:420,maxWidth:.infinity).aspectRatio(16.0/9.0,contentMode:.fit)
                    HStack{Button(lab.playing ? "일시정지 Space":"재생 Space"){lab.togglePlay()}.disabled(lab.camera)
                        Slider(value:Binding(get:{lab.position},set:{lab.seek($0)}),in:0...max(1,lab.duration)).disabled(lab.camera)
                        Text(String(format:"%.1f / %.1f 초",lab.position/1000,lab.duration/1000)).monospacedDigit().frame(width:112,alignment:.trailing)
                        Picker("속도",selection:$lab.rate){Text("0.5×").tag(0.5);Text("1×").tag(1.0);Text("1.5×").tag(1.5)}.frame(width:100).onChange(of:lab.rate){v in if lab.playing{lab.player.playImmediately(atRate:Float(v))}}
                    }
                }
                VStack(alignment:.leading,spacing:10){
                    Text("내 정답").foregroundStyle(.secondary);Text(lab.lastTruth).font(.title.bold()).foregroundStyle(.mint).frame(maxWidth:.infinity,alignment:.leading)
                    Text("시스템의 마지막 판정").foregroundStyle(.secondary);Text(lab.lastPrediction).font(.title.bold()).foregroundStyle(.orange)
                    Text("정답 \(lab.labels.count)  ·  판정 \(lab.predictions.count)  ·  일치 \(lab.score["tp"] as? Int ?? 0)").font(.headline)
                    Text("누락 \((lab.score["missed"] as? [Any])?.count ?? 0) · 방향 오류 \((lab.score["wrong"] as? [Any])?.count ?? 0) · 오탐 \((lab.score["extra"] as? [Any])?.count ?? 0)")
                    Text(lab.labels.isEmpty ? "정답 입력 후에 점수를 계산합니다":String(format:"F1 %.0f%% · 허용 오차 ±%.0fms",(lab.score["f1"] as? Double ?? 0)*100,lab.tolerance)).foregroundStyle(.secondary)
                    Divider();Text("← 다음 장   → 이전 장\n↑ 위 스크롤   ↓ 아래 스크롤\n+ 밝게   − 어둡게\nZ 확대   X 축소\nSpace 시작/멈춤/계속 · ↵ 저장/종료\n⌫ 마지막 정답 취소 · ⌘S 저장").font(.system(.body,design:.monospaced)).lineSpacing(4)
                    Divider();Text(model.result["reason"] as? String ?? "키 입력은 이 앱의 훈련 탭에서만 받습니다").font(.caption).fixedSize(horizontal:false,vertical:true)
                    Text("\(model.result["state"] as? String ?? "대기") · \(model.frameCount) 프레임").font(.caption)
                    let rotation=model.result["fingerRotation"] as? [String:Any] ?? [:]
                    let shape=model.result["shapeMetrics"] as? [String:Any] ?? [:]
                    Text(String(format:"손가락 축 %.0f°/초 · 펼침 %.0f%%/초 · 핀치 %.0f%%/초",rotation["velocity"] as? Double ?? 0,shape["opennessSpeed"] as? Double ?? 0,shape["pinchSpeed"] as? Double ?? 0)).font(.caption2).monospacedDigit()
                    setting("rotationThreshold","회전 기준 °/초",100...800,400)
                    setting("verticalGain","상하 민감도 ×",0.5...2,1)
                    setting("rearmMs","자동 재설정 대기 ms",150...1200,450)
                    setting("handShapeSpeedThreshold","펼침·접힘 기준 %/초",50...600,150)
                    setting("pinchSpeedThreshold","확대·축소 기준 %/초",50...600,200)
                }.frame(width:340).foregroundStyle(WorkshopPalette.ink)
            }
            TrainingPhaseBanner(phase:lab.trainingPhase,message:lab.message,busy:lab.busy)
            if let research=lab.report["autoTraining"] as? [String:Any] {
                let heldout=research["heldoutScore"] as? [String:Any] ?? [:]
                let counts=research["labelCounts"] as? [String:Int] ?? [:]
                VStack(alignment:.leading,spacing:8){
                    Text("자동 연구 결과 · 저장 세션 홀드아웃").font(.headline)
                    Text(String(format:"F1 %.0f%%  ·  적중 %d  ·  누락 %d  ·  오탐 %d",(heldout["f1"] as? Double ?? 0)*100,heldout["tp"] as? Int ?? 0,heldout["fn"] as? Int ?? 0,heldout["fp"] as? Int ?? 0)).font(.title3.bold()).monospacedDigit()
                    Text(lab.behaviorComparisonText(research)).font(.callout).monospacedDigit().fixedSize(horizontal:false,vertical:true)
                    Text("정답 라벨: "+counts.keys.sorted().map{"\(actionNames[$0] ?? $0) \(counts[$0] ?? 0)개"}.joined(separator:" · ")).font(.callout)
                    Text((research["missingActions"] as? [String] ?? []).isEmpty ? "8개 동작 라벨이 모두 포함됨":"라벨 부족: "+(research["missingActions"] as? [String] ?? []).map{actionNames[$0] ?? $0}.joined(separator:" · ")).font(.callout)
                    Text(research["autoApplyReason"] as? String ?? "후보 모델은 교차 세션 검증 전까지 자동 적용되지 않습니다").font(.caption).foregroundStyle(.secondary).fixedSize(horizontal:false,vertical:true)
                }.padding(14).frame(maxWidth:.infinity,alignment:.leading).background(WorkshopPalette.surface,in:RoundedRectangle(cornerRadius:12)).overlay(RoundedRectangle(cornerRadius:12).stroke(WorkshopPalette.line,lineWidth:1)).accessibilityElement(children:.combine)
            }
            if let timing=lab.labelTimingText{Text(timing).font(.callout).foregroundStyle(.secondary).frame(maxWidth:.infinity,alignment:.leading)}
            HStack{Button("실패 분석 / 현재 코드 재생"){lab.analyze()};Button("수치 보정안 찾기"){lab.analyze(calibrate:true)}.disabled(lab.labels.count<6);Button("검증된 보정안 적용"){lab.applyCalibration()}.disabled((lab.report["calibration"] as? [String:Any])?["mayApply"] as? Bool != true)
                Text("입력 시차");Slider(value:$lab.labelOffset,in:-700...300,onEditingChanged:{if !$0{lab.save();lab.updateScore()}}).frame(width:110);Text("\(Int(lab.labelOffset))ms").monospacedDigit()
            }.disabled(lab.active || lab.busy || lab.finishing)
            ScrollView(.horizontal){HStack{ForEach(Array(lab.failureRows.enumerated()),id:\.offset){_,r in Button("\(String(format:"%.1f",(r["at"] as? Double ?? 0)/1000))초 · \(actionNames[r["action"] as? String ?? ""] ?? "") · \(["missed":"정답 누락","wrong-direction":"방향 다름","extra":"불필요 판정"][r["kind"] as? String ?? ""] ?? "")"){lab.inspectFailure(r)}}}}
            Text(lab.message).font(.callout).textSelection(.enabled)
            if let f=lab.folder{Text(f.path).font(.caption2).foregroundStyle(.secondary).textSelection(.enabled)}
        }}.padding(18).frame(minWidth:1000,minHeight:860,maxHeight:.infinity).background(WorkshopPalette.canvas.ignoresSafeArea())
            if coachOpen{ResearchCoachSidebar(lab:lab,isOpen:$coachOpen)}
        }.padding(18).frame(minWidth:coachOpen ? 1412:1100,minHeight:900).background(WorkshopPalette.canvas.ignoresSafeArea()).tint(WorkshopPalette.accent).font(.system(.body,design:.rounded)).preferredColorScheme(workshopColorScheme(appearanceMode)).enableInjection()
    }
}

struct WorkshopRoot:View {
    @ObserveInjection var redraw
    @ObservedObject var lab:TrainingLab
    @ObservedObject var model:Workshop
    @State private var tab=0
    @State private var coachOpen=true
    var body:some View{
        TabView(selection:$tab){TrainingScreen(lab:lab,model:model,coachOpen:$coachOpen).tabItem{Text("훈련 게임")}.tag(0);Content(model:model).tabItem{Text("카메라 상세 작업실")}.tag(1)}
            .safeAreaInset(edge:.top,spacing:0){HStack{Spacer();if tab==0{Button(coachOpen ? "채팅 닫기":"연구 채팅",systemImage:"bubble.right"){coachOpen.toggle()}.help("연구 채팅 사이드바 열기/닫기")};Button("설정 열기",systemImage:"slider.horizontal.3"){tab=1}.keyboardShortcut(",",modifiers:.command).help("설정 열기 · ⌘,")}.padding(.horizontal,12).padding(.vertical,5)}
            .onChange(of:tab){lab.keyboardEnabled=$0==0}.enableInjection()
    }
}

func trainingSelfTest() throws {
    precondition(workshopColorScheme("system") == nil && workshopColorScheme("light") == .light && workshopColorScheme("dark") == .dark,"Appearance selection must use system, light and dark modes")
    precondition(ResearchCoachSummary.intent("야 이제 진행할게")=="start" && ResearchCoachSummary.intent("나 진행 완료했어!!")=="finish","Research chat must recognize start and saved-session completion")
    let dir=FileManager.default.temporaryDirectory.appendingPathComponent("selah-training-native-"+UUID().uuidString)
    try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
    defer{try? FileManager.default.removeItem(at:dir)}
    let labels=[TrainingLabel(id:UUID(),at:1234,action:"zoomIn")]
    var edited=labels
    recordTrainingLabel(&edited,at:1234,action:"scrollUp",paused:true)
    precondition(edited.count==1 && edited[0].action=="scrollUp","Paused correction must replace the label at the frozen video time")
    recordTrainingLabel(&edited,at:1500,action:"next",paused:true)
    precondition(edited.count==2 && edited[1].at==1500)
    precondition(trainingSymbols.count==8)
    let coachRoot=dir.appendingPathComponent("coach"),sessions=coachRoot.appendingPathComponent("training/sessions/session-a")
    try FileManager.default.createDirectory(at:sessions.appendingPathComponent("auto-training"),withIntermediateDirectories:true)
    let coachLabels:[[String:Any]]=[["action":"scrollUp"],["action":"scrollUp"],["action":"scrollUp"],["action":"scrollUp"],["action":"next"],["action":"next"]]
    let sessionData=try JSONSerialization.data(withJSONObject:["labels":coachLabels]);try sessionData.write(to:sessions.appendingPathComponent("session.json"))
    let reportData=try JSONSerialization.data(withJSONObject:["sourceSessionSha256":ResearchCoachSummary.sha256(sessionData),"behaviorComparisonVersion":1,"labelCounts":["scrollUp":4,"next":2],"heldoutLabelIndices":[0,1],"heldoutScore":["missed":[0,1]]]);try reportData.write(to:sessions.appendingPathComponent("auto-training/report.json"))
    let coach=ResearchCoachSummary.load(from:coachRoot)
    precondition(coach.sessions==1 && coach.totalLabels==6 && coach.misses["scrollUp"]==2 && coach.nextAction=="scrollUp")
    precondition(coach.instruction.contains("위 스크롤") && coach.instruction.contains("20회") && coach.answer("세션 데이터는?").contains("외부로 보내지 않았어요"))
    precondition(ResearchCoachSummary.staleSessions(from:coachRoot).isEmpty)
    let changedSession=try JSONSerialization.data(withJSONObject:["labels":coachLabels+[["action":"scrollUp"]]])
    try changedSession.write(to:sessions.appendingPathComponent("session.json"))
    let stale=ResearchCoachSummary.staleSessions(from:coachRoot)
    precondition(stale.count==1 && stale[0].lastPathComponent=="session.json","A saved-session change must invalidate its old research report; stale count=\(stale.count)")
    let data=try JSONEncoder().encode(labels);try data.write(to:dir.appendingPathComponent("labels.json"),options:.atomic)
    let restored=try JSONDecoder().decode([TrainingLabel].self,from:Data(contentsOf:dir.appendingPathComponent("labels.json")))
    precondition(restored.count==1 && restored[0].action=="zoomIn" && restored[0].at==1234)
    for (key,chars,action) in [(UInt16(123),"","next"),(124,"","previous"),(125,"","scrollDown"),(126,"","scrollUp"),(24,"+","brighter"),(27,"-","darker"),(6,"ㅋ","zoomIn"),(7,"ㅌ","zoomOut")] {
        let e=NSEvent.keyEvent(with:.keyDown,location:.zero,modifierFlags:[],timestamp:0,windowNumber:0,context:nil,characters:chars,charactersIgnoringModifiers:chars,isARepeat:false,keyCode:key)!
        precondition(trainingKey(e)==action)
    }
    let movie=TrainingMovie(url:dir.appendingPathComponent("camera.mov"),epoch:1000)
    var buffer:CVPixelBuffer?
    let status=CVPixelBufferCreate(kCFAllocatorDefault,64,64,kCVPixelFormatType_32BGRA,[kCVPixelBufferIOSurfacePropertiesKey:[:] as [String:Any]] as CFDictionary,&buffer)
    precondition(status==kCVReturnSuccess)
    CVPixelBufferLockBaseAddress(buffer!,[]);memset(CVPixelBufferGetBaseAddress(buffer!),0,CVPixelBufferGetDataSize(buffer!));CVPixelBufferUnlockBaseAddress(buffer!,[])
    for i in 0..<5{movie.append(buffer!,at:1000+Double(i)*100);Thread.sleep(forTimeInterval:0.03)}
    var done=false;var failure:String?
    movie.finish{failure=$0;done=true}
    let deadline=Date().addingTimeInterval(8)
    while !done && Date()<deadline{RunLoop.current.run(until:Date().addingTimeInterval(0.02))}
    precondition(done && failure==nil,"Movie finalization failed: \(failure ?? "timeout")")
    let asset=AVURLAsset(url:movie.url)
    precondition(asset.tracks(withMediaType:.video).count==1 && asset.tracks(withMediaType:.audio).isEmpty)
    precondition(asset.duration.seconds>0 && movie.written>=2)
    print("PASS: eight keyboard labels, atomic label roundtrip, actual silent MOV writer/finalization/readback (\(movie.written) frames)")
}
