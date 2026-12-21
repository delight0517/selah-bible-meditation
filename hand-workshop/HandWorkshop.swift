import SwiftUI
import AVFoundation
import Vision
import JavaScriptCore
import AppKit
import WebKit
#if DEBUG
import InjectionBundle
#endif
import HotSwiftUI

let workspace = URL(fileURLWithPath: Bundle.main.bundlePath).resolvingSymlinksInPath().deletingLastPathComponent()
let joints: [VNHumanHandPoseObservation.JointName] = [.wrist,.thumbCMC,.thumbMP,.thumbIP,.thumbTip,.indexMCP,.indexPIP,.indexDIP,.indexTip,.middleMCP,.middlePIP,.middleDIP,.middleTip,.ringMCP,.ringPIP,.ringDIP,.ringTip,.littleMCP,.littlePIP,.littleDIP,.littleTip]
let connections = [[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[0,17]]
let actionNames = ["next":"← 다음 장", "previous":"→ 이전 장", "scrollUp":"↑ 위 스크롤", "scrollDown":"↓ 아래 스크롤", "brighter":"밝게", "darker":"어둡게", "zoomIn":"확대", "zoomOut":"축소"]

struct Decision: Codable, Equatable {
    let action: String
    let source: String
    let backend: String
    let date: Date
    let dx: Double
    let dy: Double
    let elapsed: Double
    let confidence: Double
    let reason: String
    let settings: [String:Double]
    let axis: String?
    let angularVelocity: Double?
    let activeAxes: Int?
    func save(to url:URL) throws {try JSONEncoder().encode(self).write(to:url,options:.atomic)}
    static func load(from url:URL) throws -> Decision {try JSONDecoder().decode(Decision.self,from:Data(contentsOf:url))}
    var json:[String:Any] {(try? JSONSerialization.jsonObject(with:JSONEncoder().encode(self))) as? [String:Any] ?? [:]}
}

final class Workshop: NSObject, ObservableObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    @Published var image: NSImage?
    @Published var points: [CGPoint] = []
    @Published var confidence = 0.0
    @Published var status = "카메라 꺼짐"
    @Published var running = false
    @Published var starting = false
    @Published var result: [String:Any] = [:]
    @Published var lastDecision: Decision?
    @Published var lastLegacyDecision: Decision?
    @Published var compareLegacy = false
    @Published var events: [String] = []
    @Published var recording = true
    @Published var frameCount = 0
    @Published var captureFPS = 10.0
    @Published var processedFPS = 0.0
    @Published var processingLatencyMs = 0.0
    @Published var accepted = 0
    @Published var legacyCount = 0
    @Published var logPath = ""
    @Published var settings: [String:Double] = ["hideMs":500,"confidence":0.6,"smoothing":1,"minCutoff":1.0,"beta":0.5,"rotationThreshold":400,"handShapeSpeedThreshold":150]
    @Published var cameraID = ""
    @Published var backend = "mediapipe"
    @Published var modelGesture = "None"
    var inputAspect=720.0/1280.0
    var onTrainingSample:(([String:Any])->Void)?
    private var trainingMovie:TrainingMovie?
    func beginTrainingMovie(url:URL,epoch:Double){captureQueue.async{self.trainingMovie=TrainingMovie(url:url,epoch:epoch)}}
    func finishTrainingMovie(_ completion:@escaping([String:Any])->Void){captureQueue.async{
        guard let movie=self.trainingMovie else{DispatchQueue.main.async{completion(["error":"녹화 없음"])};return}
        self.trainingMovie=nil
        movie.finish{error in var receipt:[String:Any]=["written":movie.written,"dropped":movie.dropped,"width":movie.width,"height":movie.height,"path":movie.url.path];if let error=error{receipt["error"]=error};DispatchQueue.main.async{completion(receipt)}}
    }}
    func resetReplay(){js.evaluateScript("labReset()");frameCount=0;accepted=0;lastInferenceAt=nil;lastDecision=nil;result=[:];points=[]}
    func consumeReplay(_ frame:[String:Any]){
        activeBackend="mediapipe"
        let raw=frame["points"] as? [[String:Double]]
        points=raw?.map{CGPoint(x:1-($0["x"] ?? 0),y:$0["y"] ?? 0)} ?? []
        confidence=frame["score"] as? Double ?? frame["confidence"] as? Double ?? 0
        modelGesture=frame["gesture"] as? String ?? frame["modelGesture"] as? String ?? "None"
        let pose=frame["poseOverride"] as? String ?? (confidence>=0.6 ? (["Open_Palm":"open","Closed_Fist":"fist"][modelGesture] ?? "unknown"):"unknown")
        consume(raw,now:frame["at"] as? Double ?? 0,poseOverride:pose)
    }
    private var activeBackend = "vision"
    private var mpProcess: Process?
    private var mpInput: FileHandle?
    private var mpReady = false
    private var mpBusy = false
    private var mpPendingAt = 0.0
    private var pendingImage: NSImage?
    let cameras: [AVCaptureDevice] = AVCaptureDevice.DiscoverySession(deviceTypes:[.builtInWideAngleCamera,.external],mediaType:.video,position:.unspecified).devices
    let session = AVCaptureSession()
    let captureQueue = DispatchQueue(label:"hand-workshop.capture")
    let ci = CIContext(options:[.cacheIntermediates:false])
    private var js: JSContext!
    private var decisionCodeSignature = ""
    private var rejectedCodeSignature = ""
    private var codeWatchTimer: Timer?
    private var lastFrame = 0.0
    private var minimumFrameIntervalMs = 100.0
    private var lastInferenceAt: Double?
    private var generation = 0
    private var log: FileHandle?
    private var bytes = 0
    private var priorState = ""
    private var lastRecord: [String:Any] = [:]
    override init() {
        super.init()
        cameraID = cameras.first(where:{$0.position == .front})?.uniqueID ?? cameras.first?.uniqueID ?? ""
        do { js=try loadDecisionEngine() } catch { status=error.localizedDescription }
        for (name,legacy) in [("last-decision.json",false),("last-baseline-decision.json",true)] {
            let url=workspace.appendingPathComponent(name)
            if FileManager.default.fileExists(atPath:url.path) {
                do {let decision=try Decision.load(from:url);if legacy {lastLegacyDecision=decision}else{lastDecision=decision}}
                catch {event("이전 판정 읽기 실패: \(error.localizedDescription)")}
            }
        }
    }
    private func loadDecisionEngine() throws -> JSContext {
        let context=JSContext()!
        context.exceptionHandler = { _, error in NSLog("Workshop JS error: %@", error?.toString() ?? "unknown") }
        for name in ["baseline","one-euro","modules/gesture-detector","engine"] {
            let source=workspace.appendingPathComponent("\(name).js")
            let bundled=Bundle.main.resourceURL?.appendingPathComponent("\(name).js")
            guard let url=FileManager.default.fileExists(atPath:source.path) ? source as URL? : bundled else { throw NSError(domain:"Workshop",code:1,userInfo:[NSLocalizedDescriptionKey:"판정 파일 누락: \(name)"]) }
            context.exception=nil
            context.evaluateScript(try String(contentsOf:url,encoding:.utf8))
            if let error=context.exception { throw NSError(domain:"Workshop",code:5,userInfo:[NSLocalizedDescriptionKey:"\(name).js 오류: \(error.toString() ?? "JavaScript 오류")"]) }
        }
        return context
    }
    private func currentDecisionCodeSignature()->String? {
        let entries=["engine.js","modules/gesture-detector.js"].compactMap { name -> String? in
            let path=workspace.appendingPathComponent(name).path
            guard let modified=(try? FileManager.default.attributesOfItem(atPath:path)[.modificationDate]) as? Date else{return nil}
            return "\(name)=\(modified.timeIntervalSince1970)"
        }
        return entries.count == 2 ? entries.joined(separator:"|") : nil
    }
    func watchDecisionCode() {
        decisionCodeSignature=currentDecisionCodeSignature() ?? ""
        codeWatchTimer=Timer.scheduledTimer(withTimeInterval:0.5,repeats:true){[weak self] _ in self?.reloadDecisionCodeIfChanged()}
    }
    private func reloadDecisionCodeIfChanged() {
        guard let signature=currentDecisionCodeSignature(), signature != decisionCodeSignature, signature != rejectedCodeSignature else{return}
        do {
            let candidate=try loadDecisionEngine()
            guard let configData=try? JSONSerialization.data(withJSONObject:settings),let config=String(data:configData,encoding:.utf8) else{throw NSError(domain:"Workshop",code:6,userInfo:[NSLocalizedDescriptionKey:"현재 수치를 읽을 수 없습니다."])}
            candidate.exception=nil
            guard let configured=candidate.evaluateScript("JSON.stringify(labConfigure(\(config)))")?.toString(),candidate.exception==nil,let configuredData=configured.data(using:.utf8),(try? JSONSerialization.jsonObject(with:configuredData)) is [String:Any] else{throw NSError(domain:"Workshop",code:7,userInfo:[NSLocalizedDescriptionKey:"현재 설정과 호환되지 않습니다."])}
            candidate.exception=nil
            guard let probe=candidate.evaluateScript("JSON.stringify(labConsume(null,1))")?.toString(),candidate.exception==nil,let probeData=probe.data(using:.utf8),let result=try? JSONSerialization.jsonObject(with:probeData) as? [String:Any],result["state"] is String,result["action"] is String,result["settings"] is [String:Any] else{throw NSError(domain:"Workshop",code:8,userInfo:[NSLocalizedDescriptionKey:"판정 결과 형식이 올바르지 않습니다."])}
            candidate.evaluateScript("labReset()")
            js=candidate;decisionCodeSignature=signature;rejectedCodeSignature="";self.result=[:];priorState=""
            event("판정 모듈 실시간 반영 · gesture-detector.js / engine.js 정상 적용")
            write(["type":"engine-reload","at":ProcessInfo.processInfo.systemUptime*1000,"files":["modules/gesture-detector.js","engine.js"]])
        } catch {
            rejectedCodeSignature=signature;event("판정 모듈 적용 실패 · 이전 정상 코드 유지 · \(error.localizedDescription)")
        }
    }
    func event(_ text:String) {
        let stamp=DateFormatter.localizedString(from:Date(),dateStyle:.none,timeStyle:.medium)
        events.insert("\(stamp)  \(text)",at:0)
        if events.count>120 { events.removeLast(events.count-120) }
    }
    func write(_ record:[String:Any]) {
        guard recording, let log else {return}
        do {
            var data=try JSONSerialization.data(withJSONObject:record,options:[.sortedKeys]); data.append(10)
            guard bytes+data.count<=20*1024*1024 else {recording=false;event("로그 20MB 한도 도달 · 기록 중지");return}
            try log.write(contentsOf:data); bytes += data.count
        } catch {recording=false;event("기록 실패: \(error.localizedDescription)")}
    }
    func openLog() throws {
        let dir=workspace.appendingPathComponent("sessions")
        try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true,attributes:[.posixPermissions:0o700])
        let name="session-\(Int(Date().timeIntervalSince1970))-\(UUID().uuidString.prefix(6)).jsonl"
        let url=dir.appendingPathComponent(name)
        guard FileManager.default.createFile(atPath:url.path,contents:nil,attributes:[.posixPermissions:0o600]) else {throw NSError(domain:"Workshop",code:2,userInfo:[NSLocalizedDescriptionKey:"로그를 만들 수 없습니다."])}
        log=try FileHandle(forWritingTo:url);logPath=url.path;bytes=0
        write(["type":"session","date":ISO8601DateFormatter().string(from:Date()),"engine":activeBackend,"modelVersion":"MediaPipe 1.1.1 / gesture_recognizer float16 v1","smoothing":"OneEuroFilter BSD upstream","settings":settings,"captureFPS":captureFPS,"videoSaved":false])
    }
    func setCaptureFPS(_ value:Double) {
        captureFPS=min(15,max(5,value))
        let interval=1000/captureFPS
        captureQueue.async {self.minimumFrameIntervalMs=interval}
        event("카메라 목표 빈도 변경 · \(Int(captureFPS)) FPS")
        write(["type":"settings","at":ProcessInfo.processInfo.systemUptime*1000,"settings":settings,"captureFPS":captureFPS])
    }
    func configure() {
        guard let data=try? JSONSerialization.data(withJSONObject:settings),let json=String(data:data,encoding:.utf8) else{return}
        js.evaluateScript("labConfigure(\(json))")
        result=[:];priorState="";event("수치 변경 · 판정 기준점 초기화")
        write(["type":"settings","at":ProcessInfo.processInfo.systemUptime*1000,"settings":settings])
    }
    func annotate() {
        event("사용자 표시: 방금 판정 확인 필요")
        write(["type":"annotation","at":ProcessInfo.processInfo.systemUptime*1000,"label":"review-last-decision","lastDecision":lastDecision?.json ?? [:],"lastBaselineDecision":lastLegacyDecision?.json ?? [:],"lastFrame":lastRecord])
    }
    func start() {
        guard !starting && !running else{return}
        starting=true;status="카메라 권한 확인 중…"
        switch AVCaptureDevice.authorizationStatus(for:.video) {
        case .authorized: begin()
        case .notDetermined:
            AVCaptureDevice.requestAccess(for:.video) { granted in DispatchQueue.main.async {if granted {self.begin()}else{self.starting=false;self.status="카메라 권한이 거부되었습니다. 시스템 설정의 카메라 권한을 확인해 주세요.";self.proof()} } }
        default: starting=false;status="카메라 권한이 없습니다. 시스템 설정 → 개인정보 보호 및 보안 → 카메라";proof()
        }
    }
    private func begin() {
        generation += 1
        let current=generation, selected=cameraID
        activeBackend=backend
        if activeBackend=="mediapipe" {
            do {try startMediaPipe()} catch {starting=false;status="MediaPipe 시작 실패: \(error.localizedDescription)";event(status);return}
        }
        captureQueue.async {
            do {
                self.session.beginConfiguration()
                self.session.inputs.forEach{self.session.removeInput($0)}
                self.session.outputs.forEach{self.session.removeOutput($0)}
                self.session.sessionPreset = .vga640x480
                guard let camera=self.cameras.first(where:{$0.uniqueID==selected}) else {self.session.commitConfiguration();throw NSError(domain:"Workshop",code:3,userInfo:[NSLocalizedDescriptionKey:"연결된 카메라가 없습니다."])}
                let input:AVCaptureDeviceInput
                do {input=try AVCaptureDeviceInput(device:camera)} catch {self.session.commitConfiguration();throw error}
                let output=AVCaptureVideoDataOutput();output.alwaysDiscardsLateVideoFrames=true
                output.videoSettings=[kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_32BGRA]
                guard self.session.canAddInput(input),self.session.canAddOutput(output) else {self.session.commitConfiguration();throw NSError(domain:"Workshop",code:4,userInfo:[NSLocalizedDescriptionKey:"카메라 입력 구성을 지원하지 않습니다."])}
                self.session.addInput(input);self.session.addOutput(output)
                output.setSampleBufferDelegate(self,queue:self.captureQueue)
                if let connection=output.connection(with:.video),connection.isVideoMirroringSupported {connection.automaticallyAdjustsVideoMirroring=false;connection.isVideoMirrored=false}
                self.session.commitConfiguration();self.lastFrame=0;self.session.startRunning()
                DispatchQueue.main.async {
                    guard current==self.generation else {return}
                    self.starting=false;self.running=self.session.isRunning
                    self.lastInferenceAt=nil;self.processedFPS=0;self.processingLatencyMs=0
                    self.status=self.running ? "카메라 실행 중 · 영상 저장 없음" : "카메라 시작 실패"
                    self.js.evaluateScript("labReset()");self.accepted=0;self.legacyCount=0;self.frameCount=0
                    do {try self.openLog()} catch {self.recording=false;self.event(error.localizedDescription)}
                    self.event(self.status);self.proof()
                }
            } catch {DispatchQueue.main.async {self.starting=false;self.status=error.localizedDescription;self.event(self.status);self.proof()} }
        }
    }
    func stop() {
        generation += 1;running=false;starting=false
        captureQueue.async {self.session.stopRunning()}
        mpInput?.closeFile();mpInput=nil
        if let process=mpProcess,process.isRunning {process.terminate()}
        mpProcess=nil;mpReady=false;mpBusy=false;pendingImage=nil
        write(["type":"stop","frames":frameCount,"accepted":accepted,"baseline":legacyCount])
        do {try log?.synchronize();try log?.close()} catch {event("로그 닫기 실패: \(error.localizedDescription)")}
        log=nil;image=nil;points=[];result=[:];status="카메라 꺼짐 · 세션 로그 보존";event(status);proof()
    }
    func proof() {
        let r:[String:Any]=["status":status,"backend":activeBackend,"modelGesture":modelGesture,"modelReady":mpReady,"lastDecision":lastDecision?.json ?? [:],"lastBaselineDecision":lastLegacyDecision?.json ?? [:],"running":running,"frames":frameCount,"landmarkCount":points.count,"accepted":accepted,"baseline":legacyCount,"log":logPath,"at":ISO8601DateFormatter().string(from:Date())]
        if let data=try? JSONSerialization.data(withJSONObject:r,options:[.prettyPrinted,.sortedKeys]) {try? data.write(to:workspace.appendingPathComponent("runtime-status.json"),options:.atomic)}
    }
    func captureOutput(_ output:AVCaptureOutput,didOutput sampleBuffer:CMSampleBuffer,from connection:AVCaptureConnection) {
        let now=ProcessInfo.processInfo.systemUptime*1000
        guard let pixel=CMSampleBufferGetImageBuffer(sampleBuffer) else{return}
        trainingMovie?.append(pixel,at:now)
        guard now-lastFrame>=minimumFrameIntervalMs else{return}
        lastFrame=now
        let source=CIImage(cvPixelBuffer:pixel)
        let mirrored=source.transformed(by:CGAffineTransform(translationX:source.extent.width,y:0).scaledBy(x:-1,y:1))
        guard let cg=ci.createCGImage(mirrored,from:mirrored.extent) else{return}
        if activeBackend=="mediapipe" {
            guard let jpeg=ci.jpegRepresentation(of:source,colorSpace:CGColorSpaceCreateDeviceRGB(),options:[:]) else{return}
            DispatchQueue.main.async {
                guard self.running,self.mpReady,!self.mpBusy else{return}
                self.mpBusy=true;self.mpPendingAt=now;self.pendingImage=NSImage(cgImage:cg,size:NSSize(width:cg.width,height:cg.height))
                do {
                    var data=try JSONSerialization.data(withJSONObject:["at":now,"jpeg":jpeg.base64EncodedString()]);data.append(10)
                    try self.mpInput?.write(contentsOf:data)
                    let current=self.generation
                    DispatchQueue.main.asyncAfter(deadline:.now()+5){
                        if self.generation==current && self.mpBusy && self.mpPendingAt==now {self.stop();self.status="MediaPipe 응답 시간 초과 · 카메라 중지";self.event(self.status)}
                    }
                } catch {self.stop();self.status="MediaPipe 입력 실패: \(error.localizedDescription)";self.event(self.status)}
            }
            return
        }
        let request=VNDetectHumanHandPoseRequest();request.maximumHandCount=1
        let inferenceStarted=ProcessInfo.processInfo.systemUptime
        do {
            try VNImageRequestHandler(cvPixelBuffer:pixel,orientation:.up,options:[:]).perform([request])
            let recognized=try request.results?.first?.recognizedPoints(.all)
            let raw=joints.compactMap{recognized?[$0]}
            let complete=raw.count==21
            let confidence=complete ? Double(raw.map{$0.confidence}.min() ?? 0) : 0
            let coordinates=raw.map{["x":Double($0.location.x),"y":1-Double($0.location.y)]}
            DispatchQueue.main.async {
                guard self.running else{return}
                self.processingLatencyMs=(ProcessInfo.processInfo.systemUptime-inferenceStarted)*1000
                self.image=NSImage(cgImage:cg,size:NSSize(width:cg.width,height:cg.height))
                self.confidence=confidence
                let valid=complete && confidence >= (self.settings["confidence"] ?? 0.12)
                self.points=valid ? coordinates.map{CGPoint(x:1-$0["x"]!,y:$0["y"]!)} : []
                self.consume(valid ? coordinates : nil,now:now)
            }
        } catch {DispatchQueue.main.async {if self.running {self.event("손 추적 오류: \(error.localizedDescription)");self.consume(nil,now:now)}}}
    }
    private func startMediaPipe() throws {
        let process=Process(),input=Pipe(),output=Pipe(),current=generation
        process.executableURL=workspace.appendingPathComponent("runtime/bin/python")
        process.arguments=[workspace.appendingPathComponent("mediapipe-worker.py").path]
        process.standardInput=input;process.standardOutput=output;process.standardError=FileHandle.nullDevice
        process.environment=ProcessInfo.processInfo.environment.merging(["PYTHONUNBUFFERED":"1","OMP_NUM_THREADS":"2"]){_,new in new}
        mpReady=false;mpBusy=false
        try process.run();mpProcess=process;mpInput=input.fileHandleForWriting
        DispatchQueue.global(qos:.userInitiated).async {
            var buffer=Data()
            while true {
                let chunk=output.fileHandleForReading.availableData
                if chunk.isEmpty {break}
                buffer.append(chunk)
                if buffer.count>2000000 {process.terminate();break}
                while let end=buffer.firstIndex(of:10) {
                    let line=buffer[..<end];buffer.removeSubrange(...end)
                    guard let row=(try? JSONSerialization.jsonObject(with:Data(line))) as? [String:Any] else{continue}
                    DispatchQueue.main.async {
                        guard self.generation==current else{return}
                        self.receiveMediaPipe(row)
                    }
                }
            }
            DispatchQueue.main.async {
                if self.generation==current && (self.running || self.starting) {self.stop();self.status="MediaPipe 프로세스 종료 · 카메라 중지";self.event(self.status)}
            }
        }
        DispatchQueue.main.asyncAfter(deadline:.now()+20){
            if self.generation==current && !self.mpReady {self.stop();self.status="MediaPipe 모델 준비 시간 초과";self.event(self.status)}
        }
    }
    private func receiveMediaPipe(_ row:[String:Any]) {
        if row["ready"] as? Bool == true {mpReady=true;event("MediaPipe 모델 준비 완료 · \(row["version"] ?? "")");return}
        if let error=row["error"] as? String {stop();status="MediaPipe 오류: \(error)";event(status);return}
        guard running,let timestamp=row["at"] as? Double else{return}
        mpBusy=false;image=pendingImage;pendingImage=nil
        processingLatencyMs=max(0,ProcessInfo.processInfo.systemUptime*1000-mpPendingAt)
        confidence=row["score"] as? Double ?? 0
        modelGesture=row["gesture"] as? String ?? "None"
        let coordinates=row["points"] as? [[String:Double]]
        points=coordinates?.map{CGPoint(x:1-($0["x"] ?? 0),y:$0["y"] ?? 0)} ?? []
        let pose=confidence >= max(0.5,settings["confidence"] ?? 0.6) ? ["Open_Palm":"open","Closed_Fist":"fist"][modelGesture] ?? "unknown" : "unknown"
        consume(coordinates,now:timestamp,poseOverride:pose)
    }
    private func retainDecision(_ action:String,source:String,metrics:[String:Any],now:Double) {
        let gesture=metrics["fingerGesture"] as? [String:Any]
        let decision=Decision(action:action,source:source,backend:activeBackend,date:Date(),dx:metrics["dx"] as? Double ?? 0,dy:metrics["dy"] as? Double ?? 0,elapsed:metrics["elapsed"] as? Double ?? 0,confidence:confidence,reason:metrics["reason"] as? String ?? "기존 셀라 판정 조건 충족",settings:source=="baseline" ? ["distance":0.18,"ratio":1.35,"cooldown":850,"window":1300,"minElapsed":170,"stablePoseFrames":3] : settings,axis:gesture?["axis"] as? String,angularVelocity:gesture?["speed"] as? Double,activeAxes:gesture?["activeAxes"] as? Int)
        let legacy=source=="baseline"
        if legacy {lastLegacyDecision=decision}else{lastDecision=decision}
        do {try decision.save(to:workspace.appendingPathComponent(legacy ? "last-baseline-decision.json" : "last-decision.json"))}
        catch {event("판정 파일 저장 실패: \(error.localizedDescription)")}
        write(["type":"decision","at":now,"decision":decision.json])
    }
    func consume(_ points:[[String:Double]]?,now:Double,poseOverride:String?=nil) {
        frameCount += 1
        if let previous=lastInferenceAt,now>previous {let instant=1000/(now-previous);processedFPS=processedFPS==0 ? instant : processedFPS*0.75+instant*0.25}
        lastInferenceAt=now
        let p:Any=points as Any? ?? NSNull()
        guard let input=try? JSONSerialization.data(withJSONObject:["points":p,"now":now,"poseOverride":poseOverride as Any? ?? NSNull(),"aspect":running ? Double(image?.size.width ?? 1280)/max(1,Double(image?.size.height ?? 720)):inputAspect]),let json=String(data:input,encoding:.utf8),let out=js.evaluateScript("JSON.stringify((function(v){return labConsume(v.points,v.now,v.poseOverride,v.aspect)})(\(json)))")?.toString(),let data=out.data(using:.utf8),let r=(try? JSONSerialization.jsonObject(with:data)) as? [String:Any] else {status="판정 엔진 오류";return}
        result=r
        let action=r["action"] as? String ?? "",legacy=compareLegacy ? (r["legacy"] as? [String] ?? []) : [],state=r["state"] as? String ?? ""
        if !action.isEmpty {accepted += 1;event("조정 판정: \(actionNames[action] ?? action) · \(r["reason"] ?? "")")}
        if !legacy.isEmpty {legacyCount += legacy.count;event("기존 판정: \(legacy.map{actionNames[$0] ?? $0}.joined(separator:", "))")}
        if !action.isEmpty {retainDecision(action,source:"tuned",metrics:r,now:now)}
        for legacyAction in legacy {retainDecision(legacyAction,source:"baseline",metrics:r["legacyMetrics"] as? [String:Any] ?? [:],now:now)}
        if state != priorState {event("\(state) · \(r["reason"] ?? "")");priorState=state}
        lastRecord=["type":"frame","at":now,"points":p,"confidence":confidence,"confidenceKind":activeBackend=="mediapipe" ? "gestureCategoryScore" : "minJointConfidence","backend":activeBackend,"modelGesture":modelGesture,"poseOverride":poseOverride as Any? ?? NSNull(),"result":r,"settings":settings]
        write(lastRecord)
        onTrainingSample?(lastRecord)
        if frameCount%20==0 {proof()}
    }
}

struct DecisionCardModule: NSViewRepresentable {
    let decision:Decision?
    let title:String
    let accent:String
    func makeCoordinator()->Coordinator {Coordinator()}
    func makeNSView(context:Context)->WKWebView {
        let view=WKWebView(frame:.zero)
        view.underPageBackgroundColor = .clear
        view.navigationDelegate=context.coordinator
        context.coordinator.attach(view)
        context.coordinator.update(decision,title:title,accent:accent)
        return view
    }
    func updateNSView(_ view:WKWebView,context:Context){context.coordinator.update(decision,title:title,accent:accent)}
    static func dismantleNSView(_ view:WKWebView,coordinator:Coordinator){coordinator.stop()}

    final class Coordinator:NSObject,WKNavigationDelegate {
        private let sourceURL=workspace.appendingPathComponent("modules/decision-card.html")
        private let bundledURL=Bundle.main.resourceURL!.appendingPathComponent("modules/decision-card.html")
        private weak var webView:WKWebView?
        private var timer:Timer?
        private var activeHTML:String?
        private var loadingHTML:String?
        private var activeURL:URL?
        private var loadingURL:URL?
        private var activeModified:Date?
        private var loadingModified:Date?
        private var attemptedModified:Date?
        private var payloadJSON=""
        private var lastDecision:Decision?
        private var lastTitle=""
        private var lastAccent=""

        func attach(_ view:WKWebView){
            webView=view
            let initialURL=FileManager.default.fileExists(atPath:sourceURL.path) ? sourceURL : bundledURL
            if let html=try? String(contentsOf:initialURL,encoding:.utf8){load(html,from:initialURL,modified:(try? FileManager.default.attributesOfItem(atPath:initialURL.path)[.modificationDate]) as? Date)}
            timer=Timer.scheduledTimer(withTimeInterval:0.5,repeats:true){[weak self] _ in self?.reloadIfChanged()}
        }
        func update(_ decision:Decision?,title:String,accent:String){
            guard decision != lastDecision || title != lastTitle || accent != lastAccent else{return}
            lastDecision=decision;lastTitle=title;lastAccent=accent
            let formatter=DateFormatter();formatter.locale=Locale(identifier:"ko_KR");formatter.timeStyle = .short
            var payload:[String:Any]=["title":title,"action":decision.map{actionNames[$0.action] ?? $0.action} ?? "","time":decision.map{formatter.string(from:$0.date)} ?? "","accent":accent,"metrics":"","reason":""]
            if let d=decision {
                payload["metrics"]=d.angularVelocity.map { speed in
                    "\(d.axis == "horizontal" ? "좌우축" : "상하축") · \(Int(speed))°/s · \(d.activeAxes ?? 0)/4축 일치 · 기준 \(Int(d.settings["rotationThreshold"] ?? 400))°/s"
                } ?? "Δx \(String(format:"%.3f",d.dx))  Δy \(String(format:"%.3f",d.dy))  \(Int(d.elapsed)) ms · \(d.backend == "mediapipe" ? "MediaPipe" : "Apple Vision")"
                payload["reason"]=d.reason
            }
            guard let data=try? JSONSerialization.data(withJSONObject:payload,options:[.sortedKeys]),let json=String(data:data,encoding:.utf8),json != payloadJSON else{return}
            payloadJSON=json
            render()
        }
        func stop(){timer?.invalidate();timer=nil;webView?.navigationDelegate=nil;webView=nil}
        private func reloadIfChanged(){
            guard let modified=(try? FileManager.default.attributesOfItem(atPath:sourceURL.path)[.modificationDate]) as? Date,modified != activeModified,modified != attemptedModified,let view=webView,!view.isLoading,let html=try? String(contentsOf:sourceURL,encoding:.utf8),html.contains("window.renderDecisionCard") else{return}
            attemptedModified=modified
            load(html,from:sourceURL,modified:modified)
        }
        private func load(_ html:String,from url:URL,modified:Date?){
            loadingHTML=html;loadingURL=url;loadingModified=modified
            webView?.loadHTMLString(html,baseURL:url.deletingLastPathComponent())
        }
        private func render(){
            guard !payloadJSON.isEmpty,let view=webView,!view.isLoading else{return}
            view.evaluateJavaScript("window.renderDecisionCard && window.renderDecisionCard(\(payloadJSON))")
        }
        func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!){
            webView.evaluateJavaScript("typeof window.renderDecisionCard === 'function'"){[weak self] result,_ in
                guard let self else{return}
                if result as? Bool == true {
                    self.activeHTML=self.loadingHTML;self.activeURL=self.loadingURL;self.activeModified=self.loadingModified
                    self.loadingHTML=nil;self.loadingURL=nil;self.loadingModified=nil
                    self.render()
                }else if let html=self.activeHTML,let url=self.activeURL {
                    self.loadingHTML=nil;self.loadingURL=nil;self.loadingModified=nil
                    self.webView?.loadHTMLString(html,baseURL:url.deletingLastPathComponent())
                }else if let html=try? String(contentsOf:self.bundledURL,encoding:.utf8) {
                    self.loadingHTML=nil;self.loadingURL=nil;self.loadingModified=nil
                    self.load(html,from:self.bundledURL,modified:nil)
                }
            }
        }
    }
}

struct Content:View {
    @ObserveInjection var redraw
    @ObservedObject var model:Workshop
    func metric(_ title:String,_ value:String)->some View {VStack(alignment:.leading,spacing:5){Text(title).font(.caption).foregroundStyle(.secondary);Text(value).font(.system(size:20,weight:.semibold,design:.monospaced))}.frame(maxWidth:.infinity,alignment:.leading).padding(12).background(.white.opacity(0.05),in:RoundedRectangle(cornerRadius:12))}
    func slider(_ key:String,_ title:String,_ range:ClosedRange<Double>,_ step:Double,_ unit:String)->some View {
        VStack(alignment:.leading,spacing:3){HStack{Text(title);Spacer();Text(String(format:step<1 ? "%0.2f%@" : "%0.0f%@",model.settings[key] ?? 0,unit)).monospacedDigit().foregroundStyle(.mint)};Slider(value:Binding(get:{model.settings[key] ?? 0},set:{model.settings[key]=$0;model.configure()}),in:range,step:step).accessibilityLabel(title)}
    }
    var body:some View {
        VStack(alignment:.leading,spacing:16){
            HStack(alignment:.top){VStack(alignment:.leading,spacing:4){Text("SELAH / HAND WORKSHOP").font(.caption).tracking(2).foregroundStyle(.mint);Text("손동작 작업실").font(.largeTitle.bold());Text("내 손이 어떻게 읽히는지 보고, 수치를 바꾸고, 판정을 비교하세요.").foregroundStyle(.secondary)};Spacer();Text("관찰 전용 · 실제 넘김 없음").font(.callout).padding(9).background(.mint.opacity(0.12),in:Capsule())}
            HStack(alignment:.top,spacing:20){
                ScrollView(.vertical){VStack(alignment:.leading,spacing:12){
                    ZStack{
                        RoundedRectangle(cornerRadius:18).fill(.black)
                        if let image=model.image {
                            Image(nsImage:image).resizable().aspectRatio(contentMode:.fit)
                            GeometryReader{geo in Canvas{context,size in
                                func mapped(_ p:CGPoint)->CGPoint {CGPoint(x:p.x*size.width,y:p.y*size.height)}
                                for chain in connections {var path=Path();for (i,j) in chain.enumerated() where model.points.count==21 {let p=mapped(model.points[j]);if i==0{path.move(to:p)}else{path.addLine(to:p)}};context.stroke(path,with:.color(.mint),lineWidth:2)}
                                for (i,p) in model.points.enumerated(){let pt=mapped(p);context.fill(Path(ellipseIn:CGRect(x:pt.x-4,y:pt.y-4,width:8,height:8)),with:.color(i==9 ? .orange : .white));context.draw(Text("\(i)").font(.system(size:9)).foregroundColor(.white),at:CGPoint(x:pt.x+9,y:pt.y-8))}
                                if let trail=model.result["trail"] as? [[String:Double]],trail.count>1 {var path=Path();for (i,p) in trail.enumerated(){let pt=mapped(CGPoint(x:p["x"] ?? 0,y:p["y"] ?? 0));if i==0{path.move(to:pt)}else{path.addLine(to:pt)}};context.stroke(path,with:.color(.yellow.opacity(0.7)),lineWidth:2)}

                            }}.aspectRatio(image.size.width/image.size.height,contentMode:.fit)
                        }else{VStack(spacing:10){Image(systemName:"hand.draw").font(.system(size:52)).foregroundStyle(.mint);Text("카메라를 켜면 내 모습과 손 관절이 여기에 표시됩니다.").foregroundStyle(.secondary)}}
                    }.aspectRatio(model.image.map{$0.size.width/$0.size.height} ?? 4/3,contentMode:.fit).clipShape(RoundedRectangle(cornerRadius:18))
                    HStack(alignment:.top,spacing:8){DecisionCardModule(decision:model.lastDecision,title:"마지막 조정 판정 · 새 결과가 나올 때까지 유지",accent:"#26e4c2").frame(height:120);if model.compareLegacy {DecisionCardModule(decision:model.lastLegacyDecision,title:"기존 셀라 비교 · 참고용",accent:"#ff9f0a").frame(height:120)}}
                    HStack{Circle().fill(model.running ? .mint : .gray).frame(width:8,height:8);Text(model.status).font(.callout);Spacer();Text("\(model.frameCount) frames · 목표 \(Int(model.captureFPS)) / 실효 \(String(format:"%.1f",model.processedFPS)) FPS").monospacedDigit().foregroundStyle(.secondary)}
                    HStack{metric("현재 상태",model.result["state"] as? String ?? "대기");metric("손 모양",["open":"펼친 손","fist":"주먹","unknown":"불확실"][model.result["pose"] as? String ?? ""] ?? "손 없음");metric(model.backend=="mediapipe" ? "손 모양 점수" : "최저 관절 신뢰도",String(format:"%0.0f%%",model.confidence*100))}
                    HStack{metric("가로 이동 Δx",String(format:"%0.3f",model.result["dx"] as? Double ?? 0));metric("세로 이동 Δy",String(format:"%0.3f",model.result["dy"] as? Double ?? 0));metric("측정 시간",String(format:"%0.0f ms",model.result["elapsed"] as? Double ?? 0))}
                    let rotation=model.result["palmRotation"] as? [String:Double] ?? [:]
                    let velocity=rotation["velocity"] ?? 0
                    HStack{metric("손바닥 축 각도",String(format:"%0.0f°",rotation["angle"] ?? 0));metric("회전 속도",String(format:"%@ %0.0f°/s",velocity>0 ? "시계" : velocity<0 ? "반시계" : "정지",abs(velocity)));metric("손바닥 두 축 차이",String(format:"%0.0f°",rotation["axisDisagreement"] ?? 0))}
                    let finger=model.result["fingerRotation"] as? [String:Any] ?? [:]
                    let fingerVelocity=finger["velocity"] as? Double ?? 0
                    HStack{metric("손가락 축 각도",String(format:"%0.0f°",finger["angle"] as? Double ?? 0));metric("손가락 축 속도",String(format:"%@ %0.0f°/s",fingerVelocity>0 ? "시계" : fingerVelocity<0 ? "반시계" : "정지",abs(fingerVelocity)))}
                    let pairs=finger["pairs"] as? [[String:Any]] ?? []
                    Text("상대 Δx · "+pairs.map{"\($0["base"] ?? 0)→\($0["tip"] ?? 0) \(String(format:"%+.3f",$0["dx"] as? Double ?? 0))"}.joined(separator:"   ")).font(.caption.monospaced()).foregroundStyle(.secondary)
                    let detector=model.result["fingerGesture"] as? [String:Any] ?? [:]
                    let phase=detector["phase"] as? String ?? "대기"
                    Text("판정 모듈 · \(phase) · \(Int(detector["activeAxes"] as? Int ?? 0))/4축 일치 · 기준 \(Int(model.settings["rotationThreshold"] ?? 400))°/s").font(.caption.monospaced()).foregroundStyle(.mint)
                    Text("기준 관절축: 중지 9→12 · 보조축: 검지 5→8, 약지 13→16, 새끼 17→20. 빠른 축 변화만 판정하고 느린 복귀는 넘김으로 보지 않습니다.").font(.caption).foregroundStyle(.secondary)
                    Text("① 손 화면 안에 표시 → ② 짧게 안정 → ③ 회전 또는 빠른 펼침 → ④ 손 숨김").font(.callout.bold()).foregroundStyle(.mint)
                    Text(model.result["reason"] as? String ?? "화면 안 어디서든 손바닥을 펼쳐 주세요.").font(.callout).foregroundStyle(.mint)
                    HStack{Text("기존 판정 \(model.legacyCount)").foregroundStyle(.orange);Text("/ 조정 판정 \(model.accepted)").foregroundStyle(.mint);Spacer();Button("방금 판정 표시"){model.annotate()}.disabled(!model.running)}
                }}.frame(maxWidth:.infinity)
                ScrollView { VStack(alignment:.leading,spacing:13){
                    Text("카메라 & 조정").font(.title3.bold())
                    Toggle("기존 알고리즘 비교 (참고용)",isOn:$model.compareLegacy).toggleStyle(.checkbox)
                    Picker("인식 엔진",selection:$model.backend){Text("MediaPipe · 오픈소스").tag("mediapipe");Text("Apple Vision · 비교용").tag("vision")}.disabled(model.running || model.starting).onChange(of:model.backend){_,value in model.settings["confidence"]=value=="mediapipe" ? 0.6 : 0.12;model.configure()}
                    Text(model.backend=="mediapipe" ? "MediaPipe 1.1.1 · \(model.modelGesture)" : "Apple Vision · 관절 기하 판정").font(.caption).foregroundStyle(.secondary)
                    Text("판정기: modules/gesture-detector.js · 저장 후 약 0.5초 내 교체").font(.caption).foregroundStyle(.mint)
                    Text("상태 처리: engine.js · 저장 후 약 0.5초 내 교체").font(.caption).foregroundStyle(.mint)
                    Text("판정 카드 UI: modules/decision-card.html · 저장 후 실시간 반영").font(.caption).foregroundStyle(.mint)
                    Picker("카메라",selection:$model.cameraID){ForEach(model.cameras,id:\.uniqueID){Text($0.localizedName).tag($0.uniqueID)}}.disabled(model.running || model.starting)
                    HStack{Button(model.running ? "카메라 끄기" : "카메라 켜기"){model.running ? model.stop() : model.start()}.buttonStyle(.borderedProminent).tint(.mint).disabled(model.starting);Toggle("좌표·판정 기록",isOn:$model.recording).toggleStyle(.checkbox)}
                    slider("hideMs","손 숨김 확인 시간",300...1500,100," ms")
                    HStack{Text("카메라 처리 빈도");Spacer();Text("\(Int(model.captureFPS)) FPS · \(Int(1000/model.captureFPS)) ms 간격").monospacedDigit().foregroundStyle(.mint)}
                    Slider(value:Binding(get:{model.captureFPS},set:{model.setCaptureFPS($0)}),in:5...15,step:1).accessibilityLabel("카메라 처리 빈도")
                    Text("실효 \(String(format:"%.1f",model.processedFPS)) FPS · 카메라 입력부터 판정까지 \(Int(model.processingLatencyMs)) ms").font(.caption.monospaced()).foregroundStyle(.secondary)
                    slider("rotationThreshold","관절축 최소 회전 속도",100...1200,50,"°/s")
                    slider("handShapeSpeedThreshold","손 펼침/웅크림 속도 기준",10...300,10,"%p/s")
                    slider("confidence",model.backend=="mediapipe" ? "손 모양 점수 문턱" : "최저 관절 신뢰도",(model.backend=="mediapipe" ? 0.5...0.9 : 0.1...0.9),0.05,"")
                    DisclosureGroup("One Euro · 떨림 보정") {
                        slider("smoothing","필터 켜기 0 / 1",0...1,1,"")
                        slider("minCutoff","느린 움직임 반응 (Hz)",0.2...5,0.1,"")
                        slider("beta","빠른 움직임 반응",0...10,0.1,"")
                    }
                    Button("기본값 복원"){model.settings=["hideMs":500,"confidence":0.6,"smoothing":1,"minCutoff":1.0,"beta":0.5,"rotationThreshold":400,"handShapeSpeedThreshold":150];model.settings["confidence"]=model.backend=="mediapipe" ? 0.6 : 0.12;model.configure()}
                    Divider();Text("판정 로그").font(.headline)
                    ScrollView{LazyVStack(alignment:.leading,spacing:7){ForEach(Array(model.events.enumerated()),id:\.offset){_,line in Text(line).font(.system(size:11,design:.monospaced)).textSelection(.enabled).frame(maxWidth:.infinity,alignment:.leading)}}}.frame(minHeight:100,maxHeight:.infinity)
                    Text("영상·음성은 저장하거나 전송하지 않습니다. 기록을 켜면 좌표·수치·판정을 로컬 JSONL에 저장합니다 (세션당 최대 20MB).").font(.caption).foregroundStyle(.secondary)
                    if !model.logPath.isEmpty {Text(model.logPath).font(.system(size:9,design:.monospaced)).foregroundStyle(.secondary).textSelection(.enabled)}
                }}.frame(width:340)
            }
        }.padding(24).frame(minWidth:1100,minHeight:800).background(Color(red:0.045,green:0.065,blue:0.07)).preferredColorScheme(.dark).enableInjection()
    }
}

final class Delegate:NSObject,NSApplicationDelegate {
    let model=Workshop()
    var window:NSWindow!
    var lab:TrainingLab!
    func applicationDidFinishLaunching(_ notification:Notification) {
        NSApp.setActivationPolicy(.regular)
        let menu=NSMenu();let item=NSMenuItem();let sub=NSMenu();sub.addItem(withTitle:"손동작 작업실 종료",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q");item.submenu=sub;menu.addItem(item);NSApp.mainMenu=menu
        window=NSWindow(contentRect:NSRect(x:0,y:0,width:1240,height:940),styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        lab=TrainingLab(model:model)
        window.title="Selah 손동작 훈련 · 0.9.2 (18)";window.contentView=NSHostingView(rootView:WorkshopRoot(lab:lab,model:model));window.center();window.makeKeyAndOrderFront(nil);NSApp.activate(ignoringOtherApps:true)
        model.watchDecisionCode()
        if CommandLine.arguments.contains("--start-camera"){model.start()}
    }
    func applicationShouldTerminate(_ sender:NSApplication)->NSApplication.TerminateReply {
        if lab.active && lab.camera {lab.finishRound{sender.reply(toApplicationShouldTerminate:true)};return .terminateLater}
        if lab.finishing{return .terminateCancel}
        if lab.active{lab.finishRound()};return .terminateNow
    }
    func applicationWillTerminate(_ notification:Notification){lab.shutdown();model.stop()}
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool{true}
}
@main struct WorkshopApplication { static func main() throws {
if CommandLine.arguments.contains("--training-self-test") {try trainingSelfTest()} else if CommandLine.arguments.contains("--self-test-decision") {
    let dir=FileManager.default.temporaryDirectory.appendingPathComponent("selah-decision-test-"+UUID().uuidString)
    try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
    do {
        defer {try? FileManager.default.removeItem(at:dir)}
        let url=dir.appendingPathComponent("last.json")
        let decision=Decision(action:"scrollUp",source:"tuned",backend:"fixture",date:Date(timeIntervalSince1970:0),dx:0.01,dy: -0.22,elapsed:300,confidence:0.9,reason:"fixture",settings:["rotationThreshold":400],axis:"vertical",angularVelocity:520,activeAxes:4)
        try decision.save(to:url)
        let restored=try Decision.load(from:url);precondition(restored==decision)
        let model=Workshop();model.lastDecision=decision
        model.consume(nil,now:1000)
        precondition(model.lastDecision==decision,"No-hand frames must not erase a decision")
        model.configure()
        precondition(model.lastDecision==decision,"Live setting changes must not rewrite a past decision")
        print("PASS: persistent decision roundtrip, action, metrics and timestamp")
    }
}else{
    let delegate=Delegate();NSApplication.shared.delegate=delegate;NSApplication.shared.run()
}

}}
