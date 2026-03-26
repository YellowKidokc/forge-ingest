import { useState, useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import {
  Upload, Link2, FileText, ListTodo, Library,
  Bot, Code, Settings, Menu, X, DollarSign,
  FileAudio, FileVideo, FileImage,
  CheckCircle2, Clock, AlertCircle,
  Download, Trash2, RefreshCw, Search, Filter,
  Grid, List, Plus, Save, Eye,
  Send, Copy, Zap, Globe, Music, Type,
  Sparkles, LayoutTemplate, BarChart3,
  Database, Key
} from 'lucide-react';
import * as forge from '@/lib/forge-api';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { toast } from 'sonner';

// Types
interface IngestItem {
  id: string;
  type: 'file' | 'url' | 'text';
  source: string;
  name: string;
  size?: number;
  mimeType?: string;
  outputs: string[];
  summary: boolean;
  summaryLength: 'short' | 'medium' | 'long';
  tts: boolean;
  ttsVoice: string;
  destination: 'library' | 'r2' | 'download';
  cost: number;
}

interface Job {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  inputFilename: string;
  progress: number;
  progressMessage: string;
  outputs: string[];
  cost: number;
  error?: string;
}

interface LibraryItem {
  id: string;
  title: string;
  format: string;
  wordCount: number;
  date: string;
  cost: number;
  size: number;
}

interface SwarmAgent {
  id: string;
  number: number;
  model: string;
  status: 'idle' | 'streaming' | 'complete' | 'error';
  result: string;
}

// Mock data removed — now fetched from API

const PROMPT_THEMES = [
  { id: 'summarize', name: 'Summarize', description: 'Key claims, findings, conclusions' },
  { id: 'contradictions', name: 'Contradiction Hunter', description: 'Every inconsistency and logical gap' },
  { id: 'entities', name: 'Entity Extractor', description: 'People, orgs, dates, locations' },
  { id: 'timeline', name: 'Timeline Builder', description: 'Chronological sequence of events' },
  { id: 'theophysics', name: 'Theological Lens', description: 'Theophysics framework analysis' },
  { id: 'facts', name: 'FACTS Analysis', description: 'Find/Admit/Claim/Test/Snap method' },
  { id: 'devil', name: "Devil's Advocate", description: 'Strongest case AGAINST the claims' },
  { id: 'evidence', name: 'Evidence Grader', description: 'Tier 1-4 claim classification' },
];

const MODELS = [
  { id: 'claude-sonnet', name: 'Claude Sonnet 4', provider: 'anthropic' },
  { id: 'gpt-4o', name: 'GPT-4o', provider: 'openai' },
  { id: 'llama-3', name: 'Llama 3.1 8B', provider: 'workers' },
];

function App() {
  const [activeTab, setActiveTab] = useState('ingest');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [totalCost] = useState(0.04);
  const [ingestItems, setIngestItems] = useState<IngestItem[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [library, setLibrary] = useState<LibraryItem[]>([]);

  // Fetch real data from API
  useEffect(() => {
    forge.listJobs().then(data => {
      if (data.jobs) setJobs(data.jobs.map((j: any) => ({
        id: j.id,
        status: j.status,
        inputFilename: j.input_name,
        progress: j.progress || 0,
        progressMessage: j.progress_msg || '',
        outputs: (j.outputs || []).map((o: any) => o.key),
        cost: 0,
        error: j.error,
      })));
    }).catch(() => {});

    forge.listLibrary().then(data => {
      if (data.items) setLibrary(data.items.map((item: any) => ({
        id: item.id,
        title: item.title,
        format: item.format,
        wordCount: item.word_count || 0,
        date: item.created_at || '',
        cost: 0,
        size: item.size || 0,
      })));
    }).catch(() => {});
  }, []);
  const [swarmAgents, setSwarmAgents] = useState<SwarmAgent[]>([]);
  const [swarmContext, setSwarmContext] = useState<string[]>([]);
  
  const mainRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);

  // GSAP animations on mount
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo('.nav-item', 
        { opacity: 0, y: -10 },
        { opacity: 1, y: 0, duration: 0.4, stagger: 0.05, ease: 'power2.out' }
      );
    });
    return () => ctx.revert();
  }, []);

  // Tab change animation
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo('.tab-content',
        { opacity: 0, y: 20 },
        { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out' }
      );
    });
    return () => ctx.revert();
  }, [activeTab]);

  const navItems = [
    { id: 'ingest', label: 'Ingest', icon: Upload },
    { id: 'queue', label: 'Queue', icon: ListTodo },
    { id: 'library', label: 'Library', icon: Library },
    { id: 'swarm', label: 'Swarm', icon: Bot },
    { id: 'builder', label: 'Builder', icon: Code },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-forge-bg text-forge-text font-sans">
      {/* Navigation */}
      <nav ref={navRef} className="fixed top-0 left-0 right-0 z-50 bg-forge-surface/95 backdrop-blur-md border-b border-forge-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14">
            {/* Logo */}
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded bg-gradient-to-br from-forge-gold to-forge-gold-dim flex items-center justify-center">
                <span className="font-mono font-bold text-forge-bg text-sm">F</span>
              </div>
              <span className="font-mono font-semibold text-forge-gold tracking-wider">FORGE</span>
            </div>

            {/* Desktop Nav */}
            <div className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`nav-item flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 ${
                      activeTab === item.id
                        ? 'text-forge-gold bg-forge-gold/10'
                        : 'text-forge-text-secondary hover:text-forge-text hover:bg-forge-surface-raised'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                    {item.id === 'queue' && jobs.some(j => j.status === 'processing' || j.status === 'pending') && (
                      <span className="w-2 h-2 rounded-full bg-forge-processing animate-pulse" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Cost Counter */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-md bg-forge-surface-raised border border-forge-border">
              <DollarSign className="w-3.5 h-3.5 text-forge-gold" />
              <span className="font-mono text-sm text-forge-gold">${totalCost.toFixed(2)}</span>
            </div>

            {/* Mobile Menu Button */}
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild className="md:hidden">
                <Button variant="ghost" size="icon" className="text-forge-text">
                  <Menu className="w-5 h-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 bg-forge-surface border-r border-forge-border">
                <div className="flex items-center gap-3 mb-8">
                  <div className="w-8 h-8 rounded bg-gradient-to-br from-forge-gold to-forge-gold-dim flex items-center justify-center">
                    <span className="font-mono font-bold text-forge-bg text-sm">F</span>
                  </div>
                  <span className="font-mono font-semibold text-forge-gold">FORGE</span>
                </div>
                <div className="space-y-1">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-3 rounded-md text-sm font-medium transition-all ${
                          activeTab === item.id
                            ? 'text-forge-gold bg-forge-gold/10'
                            : 'text-forge-text-secondary hover:text-forge-text hover:bg-forge-surface-raised'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
                <div className="absolute bottom-4 left-4 right-4">
                  <div className="flex items-center justify-between px-3 py-2 rounded-md bg-forge-surface-raised border border-forge-border">
                    <span className="text-sm text-forge-text-secondary">Cost</span>
                    <span className="font-mono text-sm text-forge-gold">${totalCost.toFixed(2)}</span>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main ref={mainRef} className="pt-14 min-h-screen">
        <div className="tab-content">
          {activeTab === 'ingest' && (
            <IngestTab 
              items={ingestItems} 
              setItems={setIngestItems} 
            />
          )}
          {activeTab === 'queue' && (
            <QueueTab jobs={jobs} setJobs={setJobs} />
          )}
          {activeTab === 'library' && (
            <LibraryTab items={library} />
          )}
          {activeTab === 'swarm' && (
            <SwarmTab 
              agents={swarmAgents} 
              setAgents={setSwarmAgents}
              context={swarmContext}
              setContext={setSwarmContext}
            />
          )}
          {activeTab === 'builder' && (
            <BuilderTab library={library} />
          )}
          {activeTab === 'settings' && (
            <SettingsTab />
          )}
        </div>
      </main>
    </div>
  );
}

// INGEST TAB
function IngestTab({ 
  items, 
  setItems
}: { 
  items: IngestItem[]; 
  setItems: React.Dispatch<React.SetStateAction<IngestItem[]>>;
}) {
  const [activeSubTab, setActiveSubTab] = useState('files');
  const [isDragging, setIsDragging] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [textInput, setTextInput] = useState('');
  const dropzoneRef = useRef<HTMLDivElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const files = Array.from(e.dataTransfer.files);
    files.forEach(file => {
      const newItem: IngestItem = {
        id: Math.random().toString(36).substr(2, 9),
        type: 'file',
        source: file.name,
        name: file.name,
        size: file.size,
        mimeType: file.type,
        outputs: ['markdown'],
        summary: true,
        summaryLength: 'medium',
        tts: false,
        ttsVoice: 'alloy',
        destination: 'library',
        cost: 0.01,
      };
      setItems(prev => [...prev, newItem]);
    });
    
    toast.success(`${files.length} file(s) added`);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    files.forEach(file => {
      const newItem: IngestItem = {
        id: Math.random().toString(36).substr(2, 9),
        type: 'file',
        source: file.name,
        name: file.name,
        size: file.size,
        mimeType: file.type,
        outputs: ['markdown'],
        summary: true,
        summaryLength: 'medium',
        tts: false,
        ttsVoice: 'alloy',
        destination: 'library',
        cost: 0.01,
      };
      setItems(prev => [...prev, newItem]);
    });
    toast.success(`${files.length} file(s) added`);
  };

  const handleAddUrls = () => {
    const urls = urlInput.split('\n').filter(u => u.trim());
    urls.forEach(url => {
      const newItem: IngestItem = {
        id: Math.random().toString(36).substr(2, 9),
        type: 'url',
        source: url,
        name: url.split('/').pop() || url,
        outputs: ['markdown'],
        summary: true,
        summaryLength: 'medium',
        tts: false,
        ttsVoice: 'alloy',
        destination: 'library',
        cost: 0.005,
      };
      setItems(prev => [...prev, newItem]);
    });
    setUrlInput('');
    toast.success(`${urls.length} URL(s) added`);
  };

  const handleAddText = () => {
    if (!textInput.trim()) return;
    const newItem: IngestItem = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'text',
      source: textInput.substring(0, 50) + '...',
      name: 'Pasted Text',
      outputs: ['markdown'],
      summary: false,
      summaryLength: 'medium',
      tts: false,
      ttsVoice: 'alloy',
      destination: 'library',
      cost: 0.002,
    };
    setItems(prev => [...prev, newItem]);
    setTextInput('');
    toast.success('Text added');
  };

  const updateItem = (id: string, updates: Partial<IngestItem>) => {
    setItems(prev => prev.map(item => 
      item.id === id ? { ...item, ...updates } : item
    ));
  };

  const removeItem = (id: string) => {
    setItems(prev => prev.filter(item => item.id !== id));
  };

  const clearAll = () => {
    setItems([]);
    toast.info('All items cleared');
  };

  const processAll = async () => {
    toast.success(`Processing ${items.length} items...`);

    for (const item of items) {
      try {
        let jobResult;
        if (item.type === 'file') {
          // For files, we need the actual File object — upload via FormData
          // The drop handler stores the file name; we re-read from the input
          // For now, create a text blob as placeholder
          const blob = new File([item.source], item.name, { type: item.mimeType || 'text/plain' });
          jobResult = await forge.uploadFile(blob);
        } else if (item.type === 'url') {
          const isYT = item.source.includes('youtube.com') || item.source.includes('youtu.be');
          jobResult = isYT
            ? await forge.ingestYouTube(item.source)
            : await forge.ingestUrl(item.source);
        } else {
          // Text — upload as a file
          const blob = new File([item.source], 'pasted-text.txt', { type: 'text/plain' });
          jobResult = await forge.uploadFile(blob);
        }

        // Kick off processing pipeline
        await forge.processJob(jobResult.id, {
          summary: item.summary,
          summaryLength: item.summaryLength,
          tts: item.tts,
          ttsVoice: item.ttsVoice,
          markdown: item.outputs.includes('markdown'),
          wordDoc: item.outputs.includes('docx') || item.outputs.includes('word'),
        });

        toast.success(`Processed: ${item.name}`);
      } catch (err: any) {
        toast.error(`Failed: ${item.name} — ${err.message}`);
      }
    }

    setItems([]);
    toast.success('All items processed!');
  };

  const estimatedCost = items.reduce((sum, item) => sum + item.cost, 0);

  const getFileIcon = (mimeType?: string) => {
    if (!mimeType) return <FileText className="w-5 h-5" />;
    if (mimeType.startsWith('audio/')) return <FileAudio className="w-5 h-5 text-forge-processing" />;
    if (mimeType.startsWith('video/')) return <FileVideo className="w-5 h-5 text-forge-warning" />;
    if (mimeType.startsWith('image/')) return <FileImage className="w-5 h-5 text-forge-success" />;
    if (mimeType.includes('pdf')) return <FileText className="w-5 h-5 text-forge-error" />;
    return <FileText className="w-5 h-5" />;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-forge-text mb-2">Ingest Content</h1>
        <p className="text-forge-text-secondary">Drop files, paste URLs, or enter text to process</p>
      </div>

      {/* Input Methods Tabs */}
      <Tabs value={activeSubTab} onValueChange={setActiveSubTab} className="mb-8">
        <TabsList className="bg-forge-surface border border-forge-border">
          <TabsTrigger 
            value="files" 
            className="data-[state=active]:bg-forge-gold/20 data-[state=active]:text-forge-gold"
          >
            <Upload className="w-4 h-4 mr-2" />
            Drop Files
          </TabsTrigger>
          <TabsTrigger 
            value="urls"
            className="data-[state=active]:bg-forge-gold/20 data-[state=active]:text-forge-gold"
          >
            <Link2 className="w-4 h-4 mr-2" />
            Paste URLs
          </TabsTrigger>
          <TabsTrigger 
            value="text"
            className="data-[state=active]:bg-forge-gold/20 data-[state=active]:text-forge-gold"
          >
            <Type className="w-4 h-4 mr-2" />
            Paste Text
          </TabsTrigger>
        </TabsList>

        <TabsContent value="files" className="mt-4">
          <div
            ref={dropzoneRef}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`relative border-2 border-dashed rounded-xl p-12 text-center transition-all duration-300 ${
              isDragging 
                ? 'border-forge-gold bg-forge-gold/10 scale-[1.02]' 
                : 'border-forge-border bg-forge-surface hover:border-forge-gold/50'
            }`}
          >
            <input
              type="file"
              multiple
              onChange={handleFileSelect}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <div className={`w-16 h-16 mx-auto mb-4 rounded-full bg-forge-surface-raised flex items-center justify-center transition-all ${isDragging ? 'animate-pulse-gold' : ''}`}>
              <Upload className={`w-8 h-8 ${isDragging ? 'text-forge-gold' : 'text-forge-text-muted'}`} />
            </div>
            <h3 className="text-lg font-medium text-forge-text mb-2">
              {isDragging ? 'Drop files here' : 'Drag & drop files here'}
            </h3>
            <p className="text-forge-text-muted text-sm mb-4">or click to browse</p>
            <div className="flex flex-wrap justify-center gap-2 text-xs text-forge-text-muted">
              <Badge variant="outline" className="border-forge-border">PDF</Badge>
              <Badge variant="outline" className="border-forge-border">Audio</Badge>
              <Badge variant="outline" className="border-forge-border">Video</Badge>
              <Badge variant="outline" className="border-forge-border">Images</Badge>
              <Badge variant="outline" className="border-forge-border">Docs</Badge>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="urls" className="mt-4">
          <Card className="bg-forge-surface border-forge-border">
            <CardContent className="p-6">
              <Textarea
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Paste URLs here, one per line...&#10;YouTube, TikTok, Twitter/X, web pages"
                className="min-h-[150px] bg-forge-surface-raised border-forge-border text-forge-text placeholder:text-forge-text-muted resize-none mb-4"
              />
              <div className="flex items-center justify-between">
                <div className="flex gap-2">
                  <Badge variant="outline" className="border-forge-border text-forge-text-secondary">
                    <Globe className="w-3 h-3 mr-1" />
                    YouTube
                  </Badge>
                  <Badge variant="outline" className="border-forge-border text-forge-text-secondary">
                    <Music className="w-3 h-3 mr-1" />
                    TikTok
                  </Badge>
                </div>
                <Button 
                  onClick={handleAddUrls}
                  disabled={!urlInput.trim()}
                  className="bg-forge-gold text-forge-bg hover:bg-forge-gold/90"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add URLs
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="text" className="mt-4">
          <Card className="bg-forge-surface border-forge-border">
            <CardContent className="p-6">
              <Textarea
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Paste or type your text here..."
                className="min-h-[200px] bg-forge-surface-raised border-forge-border text-forge-text placeholder:text-forge-text-muted resize-none mb-4"
              />
              <div className="flex items-center justify-between">
                <Select defaultValue="plain">
                  <SelectTrigger className="w-32 bg-forge-surface-raised border-forge-border">
                    <SelectValue placeholder="Type" />
                  </SelectTrigger>
                  <SelectContent className="bg-forge-surface border-forge-border">
                    <SelectItem value="plain">Plain</SelectItem>
                    <SelectItem value="markdown">Markdown</SelectItem>
                    <SelectItem value="html">HTML</SelectItem>
                  </SelectContent>
                </Select>
                <Button 
                  onClick={handleAddText}
                  disabled={!textInput.trim()}
                  className="bg-forge-gold text-forge-bg hover:bg-forge-gold/90"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Text
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Items List */}
      {items.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-forge-text">
              {items.length} Item{items.length !== 1 ? 's' : ''} Ready
            </h2>
            <div className="flex items-center gap-3">
              <Button 
                variant="outline" 
                size="sm"
                onClick={clearAll}
                className="border-forge-border text-forge-text-secondary hover:text-forge-error hover:border-forge-error"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Clear All
              </Button>
            </div>
          </div>

          <div className="grid gap-4">
            {items.map((item) => (
              <Card key={item.id} className="bg-forge-surface border-forge-border overflow-hidden">
                <CardContent className="p-4">
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-lg bg-forge-surface-raised flex items-center justify-center flex-shrink-0">
                      {getFileIcon(item.mimeType)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="font-medium text-forge-text truncate">{item.name}</h4>
                        <Badge variant="outline" className="text-xs border-forge-border text-forge-text-muted">
                          {item.type.toUpperCase()}
                        </Badge>
                      </div>
                      {item.size && (
                        <p className="text-xs text-forge-text-muted mb-3">
                          {(item.size / 1024 / 1024).toFixed(2)} MB
                        </p>
                      )}
                      
                      {/* Output Options */}
                      <div className="space-y-3">
                        <div>
                          <Label className="text-xs text-forge-text-secondary mb-2 block">Output Formats</Label>
                          <div className="flex flex-wrap gap-2">
                            {['markdown', 'txt', 'docx', 'html'].map(format => (
                              <label key={format} className="flex items-center gap-1.5 cursor-pointer">
                                <Checkbox 
                                  checked={item.outputs.includes(format)}
                                  onCheckedChange={(checked) => {
                                    const newOutputs = checked 
                                      ? [...item.outputs, format]
                                      : item.outputs.filter(o => o !== format);
                                    updateItem(item.id, { outputs: newOutputs });
                                  }}
                                  className="border-forge-border data-[state=checked]:bg-forge-gold data-[state=checked]:border-forge-gold"
                                />
                                <span className="text-xs text-forge-text-secondary uppercase">{format}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                        
                        <div className="flex flex-wrap items-center gap-4">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <Switch 
                              checked={item.summary}
                              onCheckedChange={(checked) => updateItem(item.id, { summary: checked })}
                              className="data-[state=checked]:bg-forge-gold"
                            />
                            <span className="text-sm text-forge-text-secondary">AI Summary</span>
                          </label>
                          
                          {item.summary && (
                            <Select 
                              value={item.summaryLength}
                              onValueChange={(v) => updateItem(item.id, { summaryLength: v as any })}
                            >
                              <SelectTrigger className="w-28 h-8 text-xs bg-forge-surface-raised border-forge-border">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="bg-forge-surface border-forge-border">
                                <SelectItem value="short">Short</SelectItem>
                                <SelectItem value="medium">Medium</SelectItem>
                                <SelectItem value="long">Long</SelectItem>
                              </SelectContent>
                            </Select>
                          )}
                          
                          <label className="flex items-center gap-2 cursor-pointer">
                            <Switch 
                              checked={item.tts}
                              onCheckedChange={(checked) => updateItem(item.id, { tts: checked })}
                              className="data-[state=checked]:bg-forge-gold"
                            />
                            <span className="text-sm text-forge-text-secondary">TTS</span>
                          </label>
                          
                          <div className="ml-auto flex items-center gap-3">
                            <span className="text-xs text-forge-gold font-mono">${item.cost.toFixed(3)}</span>
                            <button 
                              onClick={() => removeItem(item.id)}
                              className="text-forge-text-muted hover:text-forge-error transition-colors"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Batch Controls */}
          <div className="flex items-center justify-between pt-4 border-t border-forge-border">
            <div className="text-sm text-forge-text-secondary">
              Estimated cost: <span className="text-forge-gold font-mono">${estimatedCost.toFixed(3)}</span>
            </div>
            <Button 
              onClick={processAll}
              className="bg-forge-gold text-forge-bg hover:bg-forge-gold/90 px-8"
            >
              <Zap className="w-4 h-4 mr-2" />
              Process All
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// QUEUE TAB
function QueueTab({ jobs, setJobs }: { jobs: Job[]; setJobs: React.Dispatch<React.SetStateAction<Job[]>> }) {
  const activeJobs = jobs.filter(j => j.status === 'processing');
  const pendingJobs = jobs.filter(j => j.status === 'pending');
  const completedJobs = jobs.filter(j => j.status === 'completed');
  const failedJobs = jobs.filter(j => j.status === 'failed');

  const cancelJob = (id: string) => {
    setJobs(prev => prev.map(j => j.id === id ? { ...j, status: 'failed', error: 'Cancelled by user' } : j));
    toast.info('Job cancelled');
  };

  const retryJob = (id: string) => {
    setJobs(prev => prev.map(j => j.id === id ? { ...j, status: 'pending', error: undefined } : j));
    toast.info('Job queued for retry');
  };

  const clearCompleted = () => {
    setJobs(prev => prev.filter(j => j.status !== 'completed'));
    toast.info('Completed jobs cleared');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-forge-text mb-2">Job Queue</h1>
        <p className="text-forge-text-secondary">Monitor and manage your processing jobs</p>
      </div>

      <div className="space-y-6">
        {/* Active Jobs */}
        {activeJobs.length > 0 && (
          <section>
            <h2 className="text-sm font-semibold text-forge-processing uppercase tracking-wider mb-4 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-forge-processing animate-pulse" />
              Active Now ({activeJobs.length})
            </h2>
            <div className="grid gap-4">
              {activeJobs.map(job => (
                <Card key={job.id} className="bg-forge-surface border-forge-border">
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <FileAudio className="w-5 h-5 text-forge-processing" />
                        <span className="font-medium text-forge-text">{job.inputFilename}</span>
                      </div>
                      <Button 
                        variant="ghost" 
                        size="sm"
                        onClick={() => cancelJob(job.id)}
                        className="text-forge-error hover:text-forge-error hover:bg-forge-error/10"
                      >
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-forge-text-secondary">{job.progressMessage}</span>
                        <span className="text-forge-processing font-mono">{job.progress}%</span>
                      </div>
                      <Progress 
                        value={job.progress} 
                        className="h-2 bg-forge-surface-raised"
                      />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* Pending Jobs */}
        {pendingJobs.length > 0 && (
          <section>
            <h2 className="text-sm font-semibold text-forge-gold uppercase tracking-wider mb-4 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Pending ({pendingJobs.length})
            </h2>
            <div className="grid gap-2">
              {pendingJobs.map((job, i) => (
                <div key={job.id} className="flex items-center gap-4 p-3 bg-forge-surface border border-forge-border rounded-lg">
                  <span className="w-6 h-6 rounded-full bg-forge-surface-raised flex items-center justify-center text-xs text-forge-gold font-mono">
                    {i + 1}
                  </span>
                  <FileText className="w-4 h-4 text-forge-text-muted" />
                  <span className="flex-1 text-sm text-forge-text">{job.inputFilename}</span>
                  <span className="text-xs text-forge-text-muted font-mono">${job.cost.toFixed(3)}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Completed Jobs */}
        {completedJobs.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-forge-success uppercase tracking-wider flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Completed ({completedJobs.length})
              </h2>
              <Button 
                variant="outline" 
                size="sm"
                onClick={clearCompleted}
                className="border-forge-border text-forge-text-secondary"
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Clear
              </Button>
            </div>
            <div className="grid gap-2">
              {completedJobs.map(job => (
                <div key={job.id} className="flex items-center gap-4 p-3 bg-forge-surface border border-forge-border rounded-lg">
                  <CheckCircle2 className="w-4 h-4 text-forge-success" />
                  <span className="flex-1 text-sm text-forge-text">{job.inputFilename}</span>
                  <div className="flex items-center gap-2">
                    {job.outputs.map((output, i) => (
                      <Badge key={i} variant="outline" className="text-xs border-forge-border">
                        {output}
                      </Badge>
                    ))}
                  </div>
                  <Button variant="ghost" size="sm" className="h-8 text-forge-gold">
                    <Download className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Failed Jobs */}
        {failedJobs.length > 0 && (
          <section>
            <h2 className="text-sm font-semibold text-forge-error uppercase tracking-wider mb-4 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              Failed ({failedJobs.length})
            </h2>
            <div className="grid gap-2">
              {failedJobs.map(job => (
                <div key={job.id} className="flex items-center gap-4 p-3 bg-forge-surface border border-forge-error/30 rounded-lg">
                  <AlertCircle className="w-4 h-4 text-forge-error" />
                  <span className="flex-1 text-sm text-forge-text">{job.inputFilename}</span>
                  <span className="text-xs text-forge-error">{job.error}</span>
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={() => retryJob(job.id)}
                    className="h-8 text-forge-gold"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          </section>
        )}

        {jobs.length === 0 && (
          <div className="text-center py-16">
            <ListTodo className="w-16 h-16 text-forge-text-muted mx-auto mb-4" />
            <h3 className="text-lg font-medium text-forge-text mb-2">No jobs in queue</h3>
            <p className="text-forge-text-secondary">Add content in the Ingest tab to get started</p>
          </div>
        )}
      </div>
    </div>
  );
}

// LIBRARY TAB
function LibraryTab({ items }: { items: LibraryItem[] }) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterFormat, setFilterFormat] = useState('all');

  const filteredItems = items.filter(item => {
    const matchesSearch = item.title.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFormat = filterFormat === 'all' || item.format.toLowerCase() === filterFormat.toLowerCase();
    return matchesSearch && matchesFormat;
  });

  const formats = ['all', ...Array.from(new Set(items.map(i => i.format)))];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-forge-text mb-2">Library</h1>
        <p className="text-forge-text-secondary">All your processed content</p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-4 mb-6">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-forge-text-muted" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search library..."
            className="pl-10 bg-forge-surface border-forge-border text-forge-text placeholder:text-forge-text-muted"
          />
        </div>
        
        <Select value={filterFormat} onValueChange={setFilterFormat}>
          <SelectTrigger className="w-32 bg-forge-surface border-forge-border">
            <Filter className="w-4 h-4 mr-2" />
            <SelectValue placeholder="Format" />
          </SelectTrigger>
          <SelectContent className="bg-forge-surface border-forge-border">
            {formats.map(f => (
              <SelectItem key={f} value={f}>{f.toUpperCase()}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-1 bg-forge-surface border border-forge-border rounded-md p-1">
          <button
            onClick={() => setViewMode('grid')}
            className={`p-2 rounded ${viewMode === 'grid' ? 'bg-forge-gold/20 text-forge-gold' : 'text-forge-text-muted'}`}
          >
            <Grid className="w-4 h-4" />
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`p-2 rounded ${viewMode === 'list' ? 'bg-forge-gold/20 text-forge-gold' : 'text-forge-text-muted'}`}
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Storage Bar */}
      <div className="mb-6 p-4 bg-forge-surface border border-forge-border rounded-lg">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-forge-text-secondary">Storage Used</span>
          <span className="text-sm text-forge-text font-mono">45.2 MB / 1 GB</span>
        </div>
        <Progress value={4.5} className="h-2 bg-forge-surface-raised" />
      </div>

      {/* Items */}
      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map(item => (
            <Card key={item.id} className="bg-forge-surface border-forge-border hover:border-forge-gold/50 transition-colors">
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-3">
                  <Badge className="bg-forge-gold/20 text-forge-gold border-0">{item.format}</Badge>
                  <span className="text-xs text-forge-text-muted">{item.date}</span>
                </div>
                <h3 className="font-medium text-forge-text mb-2 line-clamp-2">{item.title}</h3>
                <div className="flex items-center gap-4 text-xs text-forge-text-muted mb-4">
                  <span>{item.wordCount.toLocaleString()} words</span>
                  <span>{item.size} KB</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" className="flex-1 border-forge-border text-forge-text-secondary">
                    <Eye className="w-4 h-4 mr-2" />
                    Preview
                  </Button>
                  <Button variant="outline" size="sm" className="flex-1 border-forge-border text-forge-gold">
                    <Download className="w-4 h-4 mr-2" />
                    Download
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredItems.map(item => (
            <div key={item.id} className="flex items-center gap-4 p-4 bg-forge-surface border border-forge-border rounded-lg">
              <Badge className="bg-forge-gold/20 text-forge-gold border-0">{item.format}</Badge>
              <span className="flex-1 font-medium text-forge-text">{item.title}</span>
              <span className="text-sm text-forge-text-muted">{item.wordCount.toLocaleString()} words</span>
              <span className="text-sm text-forge-text-muted">{item.date}</span>
              <span className="text-sm text-forge-gold font-mono">${item.cost.toFixed(3)}</span>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="sm" className="h-8 text-forge-text-secondary">
                  <Eye className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="sm" className="h-8 text-forge-gold">
                  <Download className="w-4 h-4" />
                </Button>
                <Button variant="ghost" size="sm" className="h-8 text-forge-text-secondary">
                  <Send className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {filteredItems.length === 0 && (
        <div className="text-center py-16">
          <Library className="w-16 h-16 text-forge-text-muted mx-auto mb-4" />
          <h3 className="text-lg font-medium text-forge-text mb-2">Library is empty</h3>
          <p className="text-forge-text-secondary">Process content to see it here</p>
        </div>
      )}
    </div>
  );
}

// SWARM TAB
function SwarmTab({ 
  agents, 
  setAgents, 
  context, 
  setContext
}: { 
  agents: SwarmAgent[]; 
  setAgents: React.Dispatch<React.SetStateAction<SwarmAgent[]>>;
  context: string[];
  setContext: React.Dispatch<React.SetStateAction<string[]>>;
}) {
  const [selectedModel, setSelectedModel] = useState('claude-sonnet');
  const [agentCount, setAgentCount] = useState(3);
  const [selectedPrompt, setSelectedPrompt] = useState('summarize');
  const [customPrompt, setCustomPrompt] = useState('');
  const [isLaunching, setIsLaunching] = useState(false);

  const launchSwarm = async () => {
    setIsLaunching(true);
    const prompt = selectedPrompt === 'custom' ? customPrompt : PROMPT_THEMES.find(p => p.id === selectedPrompt)?.description || '';

    // Build agent configs based on count
    const agentConfigs = Array.from({ length: agentCount }, (_, i) => {
      const themes = PROMPT_THEMES;
      const theme = themes[i % themes.length];
      return { id: theme.id + '-' + i, name: `${theme.name} #${i + 1}`, prompt: theme.description };
    });

    // Show streaming state
    const placeholderAgents: SwarmAgent[] = agentConfigs.map((a, i) => ({
      id: a.id,
      number: i + 1,
      model: selectedModel,
      status: 'streaming' as const,
      result: '',
    }));
    setAgents(placeholderAgents);
    toast.success(`Launched ${agentCount} agents`);

    try {
      const contextText = context.join('\n\n');
      const result = await forge.runSwarm(contextText || prompt, agentConfigs);

      // Update agents with real results
      setAgents(prev => prev.map((a, i) => ({
        ...a,
        status: result.agents[i]?.status === 'complete' ? 'complete' : 'error',
        result: result.agents[i]?.result || 'No result',
      })));
    } catch (err: any) {
      toast.error(`Swarm failed: ${err.message}`);
      setAgents(prev => prev.map(a => ({ ...a, status: 'error', result: err.message })));
    }

    setIsLaunching(false);
  };

  const clearAgents = () => {
    setAgents([]);
    toast.info('Swarm cleared');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-forge-text mb-2">AI Swarm</h1>
        <p className="text-forge-text-secondary">Launch multiple AI agents simultaneously</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Context Panel */}
        <div className="lg:col-span-1 space-y-4">
          <Card className="bg-forge-surface border-forge-border">
            <CardHeader>
              <CardTitle className="text-forge-text flex items-center gap-2">
                <Database className="w-5 h-5 text-forge-gold" />
                Context
              </CardTitle>
              <CardDescription className="text-forge-text-secondary">
                Content shared by all agents
              </CardDescription>
            </CardHeader>
            <CardContent>
              {context.length === 0 ? (
                <div className="text-center py-8 border-2 border-dashed border-forge-border rounded-lg">
                  <Plus className="w-8 h-8 text-forge-text-muted mx-auto mb-2" />
                  <p className="text-sm text-forge-text-muted">Add from Library or paste text</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {context.map((ctx, i) => (
                    <div key={i} className="flex items-center gap-2 p-2 bg-forge-surface-raised rounded">
                      <FileText className="w-4 h-4 text-forge-gold" />
                      <span className="flex-1 text-sm text-forge-text truncate">{ctx}</span>
                      <button 
                        onClick={() => setContext(prev => prev.filter((_, j) => j !== i))}
                        className="text-forge-text-muted hover:text-forge-error"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Prompt Selection */}
          <Card className="bg-forge-surface border-forge-border">
            <CardHeader>
              <CardTitle className="text-forge-text flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-forge-gold" />
                Prompt Theme
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Select value={selectedPrompt} onValueChange={setSelectedPrompt}>
                <SelectTrigger className="bg-forge-surface-raised border-forge-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-forge-surface border-forge-border max-h-64">
                  {PROMPT_THEMES.map(theme => (
                    <SelectItem key={theme.id} value={theme.id}>
                      <div>
                        <div className="font-medium">{theme.name}</div>
                        <div className="text-xs text-forge-text-muted">{theme.description}</div>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              {selectedPrompt === 'custom' && (
                <Textarea
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="Enter your custom prompt..."
                  className="bg-forge-surface-raised border-forge-border text-forge-text min-h-[100px]"
                />
              )}
            </CardContent>
          </Card>
        </div>

        {/* Agent Deploy Panel */}
        <div className="lg:col-span-2 space-y-4">
          <Card className="bg-forge-surface border-forge-border">
            <CardHeader>
              <CardTitle className="text-forge-text flex items-center gap-2">
                <Bot className="w-5 h-5 text-forge-gold" />
                Deploy Agents
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Model Selection */}
              <div>
                <Label className="text-sm text-forge-text-secondary mb-2 block">Model</Label>
                <div className="flex flex-wrap gap-2">
                  {MODELS.map(model => (
                    <button
                      key={model.id}
                      onClick={() => setSelectedModel(model.id)}
                      className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${
                        selectedModel === model.id
                          ? 'bg-forge-gold/20 text-forge-gold border border-forge-gold/40'
                          : 'bg-forge-surface-raised text-forge-text-secondary border border-forge-border hover:border-forge-gold/30'
                      }`}
                    >
                      {model.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Agent Count */}
              <div>
                <Label className="text-sm text-forge-text-secondary mb-2 block">
                  Agent Count: <span className="text-forge-gold">{agentCount}</span>
                </Label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5, 6].map(n => (
                    <button
                      key={n}
                      onClick={() => setAgentCount(n)}
                      className={`w-10 h-10 rounded-md font-mono font-medium transition-all ${
                        agentCount === n
                          ? 'bg-forge-gold text-forge-bg'
                          : 'bg-forge-surface-raised text-forge-text-secondary border border-forge-border hover:border-forge-gold/30'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Launch Button */}
              <div className="flex items-center gap-4">
                <Button
                  onClick={launchSwarm}
                  disabled={isLaunching || context.length === 0}
                  className="flex-1 bg-forge-gold text-forge-bg hover:bg-forge-gold/90 h-12 text-lg font-semibold"
                >
                  {isLaunching ? (
                    <RefreshCw className="w-5 h-5 mr-2 animate-spin" />
                  ) : (
                    <Zap className="w-5 h-5 mr-2" />
                  )}
                  {isLaunching ? 'Launching...' : 'LAUNCH SWARM'}
                </Button>
                {agents.length > 0 && (
                  <Button
                    variant="outline"
                    onClick={clearAgents}
                    className="border-forge-border text-forge-text-secondary"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Results */}
          {agents.length > 0 && (
            <div className="grid gap-4">
              <h3 className="text-sm font-semibold text-forge-text-secondary uppercase tracking-wider">
                Results
              </h3>
              <div className="grid sm:grid-cols-2 gap-4">
                {agents.map(agent => (
                  <Card key={agent.id} className="bg-forge-surface border-forge-border">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-sm text-forge-text flex items-center gap-2">
                          <Bot className="w-4 h-4 text-forge-gold" />
                          Agent {agent.number}
                        </CardTitle>
                        {agent.status === 'streaming' && (
                          <span className="w-2 h-2 rounded-full bg-forge-processing animate-pulse" />
                        )}
                        {agent.status === 'complete' && (
                          <CheckCircle2 className="w-4 h-4 text-forge-success" />
                        )}
                      </div>
                    </CardHeader>
                    <CardContent>
                      {agent.status === 'streaming' ? (
                        <div className="flex items-center gap-2 text-forge-text-muted">
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span className="text-sm">Streaming...</span>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-sm text-forge-text line-clamp-4">{agent.result}</p>
                          <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" className="flex-1 border-forge-border text-forge-text-secondary">
                              <Save className="w-4 h-4 mr-2" />
                              Save
                            </Button>
                            <Button variant="outline" size="sm" className="flex-1 border-forge-border text-forge-text-secondary">
                              <Copy className="w-4 h-4 mr-2" />
                              Copy
                            </Button>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
              
              {agents.every(a => a.status === 'complete') && agents.length >= 2 && (
                <Button variant="outline" className="border-forge-gold text-forge-gold">
                  <Eye className="w-4 h-4 mr-2" />
                  Compare Results
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// BUILDER TAB
function BuilderTab({ library }: { library: LibraryItem[] }) {
  const [htmlContent, setHtmlContent] = useState(`<!DOCTYPE html>
<html>
<head>
  <title>My Report</title>
  <style>
    body { font-family: sans-serif; max-width: 800px; margin: 0 auto; padding: 2rem; }
    h1 { color: #F2C94C; }
  </style>
</head>
<body>
  <h1>Report Title</h1>
  <p>Start building your custom output...</p>
</body>
</html>`);
  const [selectedTemplate, setSelectedTemplate] = useState('blank');

  const templates = [
    { id: 'blank', name: 'Blank', description: 'Start from scratch' },
    { id: 'article', name: 'Article', description: 'Blog post format' },
    { id: 'report', name: 'Report', description: 'Professional report' },
    { id: 'comparison', name: 'Comparison', description: 'Side-by-side analysis' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-forge-text mb-2">Builder</h1>
        <p className="text-forge-text-secondary">Create custom output templates and reports</p>
      </div>

      <div className="grid lg:grid-cols-5 gap-6 h-[calc(100vh-250px)]">
        {/* Editor */}
        <div className="lg:col-span-3 flex flex-col">
          <div className="flex items-center gap-2 mb-4">
            <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
              <SelectTrigger className="w-40 bg-forge-surface border-forge-border">
                <LayoutTemplate className="w-4 h-4 mr-2" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-forge-surface border-forge-border">
                {templates.map(t => (
                  <SelectItem key={t.id} value={t.id}>
                    <div>
                      <div className="font-medium">{t.name}</div>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            
            <Select>
              <SelectTrigger className="w-40 bg-forge-surface border-forge-border">
                <Database className="w-4 h-4 mr-2" />
                <span>Insert Content</span>
              </SelectTrigger>
              <SelectContent className="bg-forge-surface border-forge-border">
                {library.map(item => (
                  <SelectItem key={item.id} value={item.id}>{item.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            
            <div className="flex-1" />
            
            <Button variant="outline" size="sm" className="border-forge-border text-forge-text-secondary">
              <Save className="w-4 h-4 mr-2" />
              Save
            </Button>
            <Button variant="outline" size="sm" className="border-forge-gold text-forge-gold">
              <Download className="w-4 h-4 mr-2" />
              Export HTML
            </Button>
          </div>
          
          <Textarea
            value={htmlContent}
            onChange={(e) => setHtmlContent(e.target.value)}
            className="flex-1 font-mono text-sm bg-forge-surface border-forge-border text-forge-text resize-none"
            spellCheck={false}
          />
        </div>

        {/* Preview */}
        <div className="lg:col-span-2 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-forge-text-secondary uppercase tracking-wider">
              Live Preview
            </h3>
            <Button variant="ghost" size="sm" className="h-8 text-forge-text-secondary">
              <Eye className="w-4 h-4 mr-2" />
              Refresh
            </Button>
          </div>
          <div className="flex-1 bg-white rounded-lg overflow-hidden">
            <iframe
              srcDoc={htmlContent}
              className="w-full h-full border-0"
              title="Preview"
              sandbox="allow-scripts"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

// SETTINGS TAB
function SettingsTab() {
  const [anthropicKey, setAnthropicKey] = useState('');
  const [openaiKey, setOpenaiKey] = useState('');
  const [defaultSummaryLength, setDefaultSummaryLength] = useState('medium');
  const [autoSummarize, setAutoSummarize] = useState(true);
  const [monthlyBudget, setMonthlyBudget] = useState(50);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-forge-text mb-2">Settings</h1>
        <p className="text-forge-text-secondary">Configure your FORGE environment</p>
      </div>

      <div className="space-y-6">
        {/* API Connections */}
        <Card className="bg-forge-surface border-forge-border">
          <CardHeader>
            <CardTitle className="text-forge-text flex items-center gap-2">
              <Key className="w-5 h-5 text-forge-gold" />
              API Connections
            </CardTitle>
            <CardDescription className="text-forge-text-secondary">
              Manage your AI provider API keys
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Anthropic */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="font-medium text-forge-text">Anthropic</span>
                <Badge variant="outline" className="text-xs border-forge-border text-forge-text-muted">
                  Claude Sonnet 4, Claude Haiku
                </Badge>
              </div>
              <div className="flex gap-2">
                <Input
                  type="password"
                  value={anthropicKey}
                  onChange={(e) => setAnthropicKey(e.target.value)}
                  placeholder="sk-ant-..."
                  className="flex-1 bg-forge-surface-raised border-forge-border text-forge-text"
                />
                <Button variant="outline" className="border-forge-border text-forge-text-secondary">
                  Test
                </Button>
              </div>
            </div>

            <Separator className="bg-forge-border" />

            {/* OpenAI */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="font-medium text-forge-text">OpenAI</span>
                <Badge variant="outline" className="text-xs border-forge-border text-forge-text-muted">
                  GPT-4o, GPT-4o-mini, Whisper
                </Badge>
              </div>
              <div className="flex gap-2">
                <Input
                  type="password"
                  value={openaiKey}
                  onChange={(e) => setOpenaiKey(e.target.value)}
                  placeholder="sk-..."
                  className="flex-1 bg-forge-surface-raised border-forge-border text-forge-text"
                />
                <Button variant="outline" className="border-forge-border text-forge-text-secondary">
                  Test
                </Button>
              </div>
            </div>

            <Separator className="bg-forge-border" />

            {/* Cloudflare Workers AI */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="font-medium text-forge-text">Cloudflare Workers AI</span>
                <Badge className="bg-forge-success/20 text-forge-success border-0 text-xs">
                  Always Available
                </Badge>
              </div>
              <div className="p-3 bg-forge-surface-raised rounded-md">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-forge-text-secondary">Account ID</span>
                  <span className="font-mono text-forge-text">auto-detected</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className="border-forge-border text-forge-text-secondary">Whisper</Badge>
                <Badge variant="outline" className="border-forge-border text-forge-text-secondary">Llama 3.1 8B</Badge>
                <Badge variant="outline" className="border-forge-border text-forge-text-secondary">Llama 3.2 Vision</Badge>
                <Badge variant="outline" className="border-forge-border text-forge-text-secondary">SpeechT5</Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Default Preferences */}
        <Card className="bg-forge-surface border-forge-border">
          <CardHeader>
            <CardTitle className="text-forge-text flex items-center gap-2">
              <Settings className="w-5 h-5 text-forge-gold" />
              Default Preferences
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-forge-text">Default Summary Length</Label>
                <p className="text-sm text-forge-text-muted">Preferred length for AI summaries</p>
              </div>
              <Select value={defaultSummaryLength} onValueChange={setDefaultSummaryLength}>
                <SelectTrigger className="w-32 bg-forge-surface-raised border-forge-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-forge-surface border-forge-border">
                  <SelectItem value="short">Short</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="long">Long</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Separator className="bg-forge-border" />

            <div className="flex items-center justify-between">
              <div>
                <Label className="text-forge-text">Auto-summarize Uploads</Label>
                <p className="text-sm text-forge-text-muted">Automatically generate summaries</p>
              </div>
              <Switch 
                checked={autoSummarize}
                onCheckedChange={setAutoSummarize}
                className="data-[state=checked]:bg-forge-gold"
              />
            </div>
          </CardContent>
        </Card>

        {/* Cost Tracking */}
        <Card className="bg-forge-surface border-forge-border">
          <CardHeader>
            <CardTitle className="text-forge-text flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-forge-gold" />
              Cost Tracking
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="p-4 bg-forge-surface-raised rounded-lg text-center">
                <p className="text-2xl font-mono text-forge-gold">$12.45</p>
                <p className="text-xs text-forge-text-muted">This Month</p>
              </div>
              <div className="p-4 bg-forge-surface-raised rounded-lg text-center">
                <p className="text-2xl font-mono text-forge-processing">$0.04</p>
                <p className="text-xs text-forge-text-muted">This Session</p>
              </div>
              <div className="p-4 bg-forge-surface-raised rounded-lg text-center">
                <p className="text-2xl font-mono text-forge-success">$156.78</p>
                <p className="text-xs text-forge-text-muted">All Time</p>
              </div>
            </div>

            <div>
              <Label className="text-forge-text mb-2 block">Monthly Budget Alert</Label>
              <div className="flex items-center gap-4">
                <Input
                  type="number"
                  value={monthlyBudget}
                  onChange={(e) => setMonthlyBudget(Number(e.target.value))}
                  className="w-32 bg-forge-surface-raised border-forge-border text-forge-text"
                />
                <span className="text-forge-text-secondary">$</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* PWA */}
        <Card className="bg-forge-surface border-forge-border">
          <CardHeader>
            <CardTitle className="text-forge-text flex items-center gap-2">
              <Download className="w-5 h-5 text-forge-gold" />
              App Installation
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-forge-text font-medium">FORGE Ingest Engine</p>
                <p className="text-sm text-forge-text-muted">Version 2.0.0 • Last updated: March 2026</p>
              </div>
              <Button className="bg-forge-gold text-forge-bg hover:bg-forge-gold/90">
                <Download className="w-4 h-4 mr-2" />
                Install
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default App;
