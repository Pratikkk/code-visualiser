"use client";

import { LANGUAGES, type Language } from "@/lib/samples";
import { levelForXp } from "@/lib/learning";
import { toast } from "@/hooks/use-toast";
import { useVisualizer } from "@/hooks";

import {
  Header,
  CodePanel,
  FlowPanel,
  InspectorPanel,
  Controls,
  Dialogs,
  Footer,
} from "@/components/layout";

import { AISettingsDialog } from "@/components/visualizer/AISettingsDialog";

export default function Home() {
  // --------------------------- state & actions (from hook) ---------------------------
  const {
    language,
    setLanguage,
    code,
    setCode,
    result,
    sqlRun,
    vizCode,
    stepIdx,
    setStepIdx,
    playing,
    setPlaying,
    speedMs,
    setSpeedMs,
    selectedNodeId,
    setSelectedNodeId,
    analyzing,
    analyzeError,
    isSql,
    runsLocally,
    predictMode,
    setPredictMode,
    pendingQ,
    setPendingQ,
    predScore,
    breakpoints,
    toggleBreakpoint,
    canUndo,
    canRedo,
    undo,
    redo,
    reset,
    pausedByBreakpoint,
    setPausedByBreakpoint,
    shortcutsOpen,
    setShortcutsOpen,
    settingsOpen,
    setSettingsOpen,
    schemaOpen,
    setSchemaOpen,
    sideTab,
    setSideTab,
    loop,
    setLoop,
    narrate,
    setNarrate,
    sfxOn,
    setSfxOn,
    restored,
    setRestored,
    learning,
    award,

    // Derived
    steps,
    flow,
    currentStep,
    activeNodeId,
    visitedIds,
    outputsSoFar,
    allOutputs,
    changedNames,
    activeLine,
    parseErrorLine,
    visual,
    langSamples,
    dailyChallenge,
    dailyDone,
    challengeLoaded,
    insights,
    complexity,
    atEnd,

    // Actions
    visualize,
    handleToggleBreakpoint,
    jumpOutput,
    requestNext,
    resolvePrediction,
    skipPrediction,
    handleNodeClick,
    runVisualize,
    autoDetectLanguage,
    loadSample,
    changeLanguage,
    copyShareLink,
    exportReport,
    stop,
  } = useVisualizer();

  const langLabel = (id: string) => LANGUAGES.find((l) => l.id === id)?.label ?? id;

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50">
      <Header
        shortcutsOpen={shortcutsOpen}
        setShortcutsOpen={setShortcutsOpen}
        settingsOpen={settingsOpen}
        setSettingsOpen={setSettingsOpen}
        language={language}
        langLabel={langLabel}
        copyShareLink={copyShareLink}
        exportReport={exportReport}
        steps={steps}
        isSql={isSql}
        setSchemaOpen={setSchemaOpen}
        learning={learning}
        levelForXp={levelForXp}
        dailyChallenge={dailyChallenge}
        dailyDone={dailyDone}
        challengeLoaded={challengeLoaded}
        loadSample={loadSample}
        onPredictModeToggle={() => setPredictMode(!predictMode)}
        predictMode={predictMode}
        predScore={predScore}
        onLoadChallenge={() => dailyChallenge && loadSample(dailyChallenge.sampleId)}
      />

      <main className="mx-auto w-full max-w-[1680px] flex-1 px-4 py-4">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[360px_minmax(0,1fr)_420px] h-full">
          <CodePanel
            language={language}
            setLanguage={setLanguage}
            code={code}
            setCode={setCode}
            result={result}
            analyzing={analyzing}
            analyzeError={analyzeError}
            runsLocally={runsLocally}
            isSql={isSql}
            activeLine={activeLine}
            parseErrorLine={parseErrorLine}
            breakpoints={breakpoints}
            onToggleBreakpoint={handleToggleBreakpoint}
            onVisualize={runVisualize}
            autoDetectLanguage={autoDetectLanguage}
            loadSample={loadSample}
            canUndo={canUndo}
            canRedo={canRedo}
            undo={undo}
            redo={redo}
          />

          <FlowPanel
            flow={flow}
            isSql={isSql}
            sqlRun={sqlRun}
            steps={steps}
            stepIdx={stepIdx}
            setStepIdx={setStepIdx}
            activeNodeId={activeNodeId}
            visitedIds={visitedIds}
            selectedNodeId={selectedNodeId}
            onSelect={handleNodeClick}
            visual={visual}
            analyzing={analyzing}
            atEnd={atEnd}
            playing={playing}
            setPlaying={setPlaying}
            speedMs={speedMs}
            setSpeedMs={setSpeedMs}
            narrate={narrate}
            setNarrate={setNarrate}
            sfxOn={sfxOn}
            setSfxOn={setSfxOn}
            loop={loop}
            setLoop={setLoop}
            predictMode={predictMode}
            setPredictMode={setPredictMode}
            predScore={predScore}
            pendingQ={pendingQ}
            stop={stop}
            requestNext={requestNext}
            currentStep={currentStep}
            pausedByBreakpoint={pausedByBreakpoint}
            language={language}
            langLabel={langLabel}
            copyShareLink={copyShareLink}
            exportReport={exportReport}
            setSchemaOpen={setSchemaOpen}
            learning={learning}
            levelForXp={levelForXp}
            sideTab={sideTab}
            setSideTab={setSideTab}
            complexity={complexity}
            insights={insights}
            setPendingQ={setPendingQ}
            handleNodeClick={handleNodeClick}
            breakpoints={breakpoints}
            setPausedByBreakpoint={setPausedByBreakpoint}
            runsLocally={runsLocally}
            runVisualize={runVisualize}
            langSamples={langSamples}
            dailyChallenge={dailyChallenge}
            dailyDone={dailyDone}
            challengeLoaded={challengeLoaded}
            loadSample={loadSample}
            onPredictModeToggle={() => setPredictMode(!predictMode)}
            onLoadChallenge={() => dailyChallenge && loadSample(dailyChallenge.sampleId)}
          />

          <InspectorPanel
            sideTab={sideTab}
            setSideTab={setSideTab}
            currentStep={currentStep}
            steps={steps}
            stepIdx={stepIdx}
            changedNames={changedNames}
            flow={flow}
            activeNodeId={activeNodeId}
            language={language}
            vizCode={vizCode}
            allOutputs={allOutputs}
            outputsSoFar={outputsSoFar}
            complexity={complexity}
            result={result}
            breakpoints={breakpoints}
            stop={stop}
            setStepIdx={setStepIdx}
            learning={learning}
            dailyChallenge={dailyChallenge}
            dailyDone={dailyDone}
            challengeLoaded={challengeLoaded}
            loadSample={loadSample}
            award={award}
          />
        </div>
      </main>

      <Dialogs
        shortcutsOpen={shortcutsOpen}
        setShortcutsOpen={setShortcutsOpen}
        settingsOpen={settingsOpen}
        setSettingsOpen={setSettingsOpen}
        schemaOpen={schemaOpen}
        setSchemaOpen={setSchemaOpen}
        code={code}
        setCode={setCode}
        toast={toast}
      />

      <Footer />
    </div>
  );
}
