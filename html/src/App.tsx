import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useRef } from 'react';
import {
  addEdge,
  Background,
  BackgroundVariant,
  Connection,
  ConnectionMode,
  Controls,
  Edge,
  Handle,
  MarkerType,
  MiniMap,
  type Node as XyNode,
  type NodeProps,
  NodeResizer,
  Position,
  ReactFlow,
  ReactFlowInstance,
  useEdgesState,
  useNodesState,
  ViewportPortal
} from '@xyflow/react';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? 'http://127.0.0.1:8000';

type ApiResponse<T> = {
  code: number;
  data: T;
  message?: string;
  error?: string;
};

type ViewportState = {
  x: number;
  y: number;
  zoom: number;
};

type SavedViewportState = ViewportState & {
  drawings?: DrawStroke[];
};

type DrawPoint = {
  x: number;
  y: number;
};

type DrawStroke = {
  id: string;
  color: string;
  width: number;
  points: DrawPoint[];
};

type CanvasSnapshot = {
  nodes: FlowNode[];
  edges: Edge[];
  drawings: DrawStroke[];
};

type ReviewSummary = {
  id: number;
  name: string;
  description: string;
  review_start_time: string;
  status: string;
  create_time: string;
  update_time: string;
  viewport?: SavedViewportState | null;
};

type ReviewNodeRecord = {
  node_key: string;
  parent_key?: string | null;
  node_type: string;
  shape_type: string;
  level: number;
  title: string;
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
  sort_order: number;
  collapsed: boolean;
  style?: Record<string, unknown> | null;
  extra?: Record<string, unknown> | null;
};

type ReviewEdgeRecord = {
  edge_key: string;
  source_node_key: string;
  source_handle: string;
  target_node_key: string;
  target_handle: string;
  label: string;
  style?: Record<string, unknown> | null;
};

type ReviewTableCellRecord = {
  node_key: string;
  row_index: number;
  col_index: number;
  cell_key: string;
  content: string;
  width: number;
  height: number;
  row_span: number;
  col_span: number;
  style?: Record<string, unknown> | null;
};

type ReviewDetail = ReviewSummary & {
  nodes: ReviewNodeRecord[];
  edges: ReviewEdgeRecord[];
  table_cells: ReviewTableCellRecord[];
};

type TableModel = {
  rows: number;
  cols: number;
  colWidths: number[];
  rowHeights: number[];
  cells: Record<string, string>;
};

type TrendType = '' | '启动' | '上涨中' | '震荡' | '下跌' | '破位';
type KeyPointType = '3日线' | '5日线' | '10日线' | '20日线';
type DailyReviewStockType = '' | 'core' | 'trendLeader' | 'catchUp';

type DailyReviewStock = {
  id: string;
  name: string;
  gain: string;
  trend: TrendType;
  keyPoints: KeyPointType[];
  stockType: DailyReviewStockType;
  note: string;
};

type DailyReviewRecord = {
  id: string;
  date: string;
  comment: string;
  stocks: DailyReviewStock[];
};

type DailyReviewModel = {
  activeDate: string;
  records: DailyReviewRecord[];
};

type TextStyle = {
  fontSize: number;
  color: string;
};

type TextStyleTarget = 'title' | 'content';
type StickerType = 'sun' | 'moon' | 'star' | 'heart' | 'cloud' | 'flower' | 'flag' | 'check' | 'alert' | 'idea' | 'rocket' | 'pin' | 'smile';
type TableDimensionAction = 'insert' | 'delete';
type DailyReviewTextField = 'stockName' | 'stockNote' | 'comment';

type TextStyleDefaults = Record<TextStyleTarget, TextStyle>;

type ActiveTextEdit = {
  nodeId: string;
  target: TextStyleTarget;
  rowIndex?: number;
  colIndex?: number;
  dailyReviewField?: DailyReviewTextField;
  dailyReviewStockId?: string;
};

type CanvasNodeState = {
  nodeType: 'shape' | 'text' | 'date' | 'table' | 'sticker' | 'dailyReview';
  shapeType: '' | 'circle' | 'rect' | StickerType;
  level: number;
  title: string;
  content: string;
  collapsed: boolean;
  parentKey?: string | null;
  table?: TableModel;
  dailyReview?: DailyReviewModel;
  textStyle: TextStyle;
  titleStyle: TextStyle;
  contentStyle: TextStyle;
  backgroundColor?: string;
  autoFocusContent?: boolean;
  autoRemoveWhenBlank?: boolean;
  width: number;
  height: number;
};

type CanvasNodeData = CanvasNodeState & {
  childCount: number;
  isHidden: boolean;
  showHandles: boolean;
  onFieldChange: (nodeId: string, field: 'title' | 'content', value: string) => void;
  onToggleCollapse: (nodeId: string) => void;
  onRemove: (nodeId: string) => void;
  onCellChange: (nodeId: string, rowIndex: number, colIndex: number, value: string) => void;
  onTableMetricChange: (nodeId: string, dimension: 'row' | 'col', index: number, value: number) => void;
  onTableDimensionChange: (nodeId: string, dimension: 'row' | 'col', action: TableDimensionAction, index: number) => void;
  onDailyReviewChange: (nodeId: string, value: DailyReviewModel) => void;
  onTextStyleChange: (nodeId: string, target: TextStyleTarget, value: Partial<TextStyle>) => void;
  onCellFocus: (nodeId: string, rowIndex: number, colIndex: number) => void;
  onResizeStop: (nodeId: string, width: number, height: number) => void;
  onHoverChange: (nodeId: string, entering: boolean) => void;
  onCompositionChange: (composing: boolean) => void;
  onInputFocus: (nodeId: string, target: TextStyleTarget, context?: Pick<ActiveTextEdit, 'dailyReviewField' | 'dailyReviewStockId'>) => void;
  onInputBlur: (nodeId: string) => void;
  autoFocusContent: boolean;
};

type FlowNode = XyNode<CanvasNodeState>;
type RenderNode = XyNode<CanvasNodeData>;

type ToolMode =
  | { kind: 'shape'; shapeType: 'circle' | 'rect' }
  | { kind: 'text' }
  | { kind: 'date' }
  | { kind: 'table' }
  | { kind: 'dailyReview' }
  | { kind: 'sticker'; stickerType: StickerType }
  | { kind: 'draw' }
  | null;

type NodeContextMenu = {
  nodeId: string;
  mode?: 'main' | 'tableSize';
};

const DEFAULT_VIEWPORT: ViewportState = { x: 0, y: 0, zoom: 1 };
const DEFAULT_TEXT_STYLE: TextStyle = { fontSize: 14, color: '#173439' };
const TEXT_STYLE_DEFAULTS_STORAGE_KEY = 'review-analysis-text-style-defaults';
const MIN_FONT_SIZE = 10;
const MAX_FONT_SIZE = 48;
const COMMON_TEXT_COLORS = ['#173439', '#000000', '#ffffff', '#8b462d', '#b91c1c', '#d97706', '#15803d', '#1d4ed8', '#6d28d9'];
const COMMON_BACKGROUND_COLORS = ['', '#ffffff', '#fff4dc', '#eaf8f0', '#e8f3f8', '#ffe4e6', '#fef3c7', '#dcfce7', '#dbeafe', '#ede9fe'];
const DEFAULT_EDGE_COLOR = '#215253';
const DEFAULT_EDGE_WIDTH = 2;
const EDGE_WIDTH_OPTIONS = [1, 2, 3, 4, 6, 8];
const DEFAULT_DRAW_COLOR = '#173439';
const DEFAULT_DRAW_WIDTH = 3;
const DRAW_WIDTH_OPTIONS = [2, 3, 5, 8, 12, 18];
const TREND_OPTIONS: TrendType[] = ['', '启动', '上涨中', '震荡', '下跌', '破位'];
const KEY_POINT_OPTIONS: KeyPointType[] = ['3日线', '5日线', '10日线', '20日线'];
const DAILY_REVIEW_STOCK_TYPE_OPTIONS: { value: DailyReviewStockType; label: string }[] = [
  { value: '', label: '清除类型' },
  { value: 'core', label: '核心' },
  { value: 'trendLeader', label: '趋势中军' },
  { value: 'catchUp', label: '补涨' }
];
const STICKER_OPTIONS: { type: StickerType; label: string }[] = [
  { type: 'sun', label: '太阳' },
  { type: 'moon', label: '月亮' },
  { type: 'star', label: '星星' },
  { type: 'heart', label: '爱心' },
  { type: 'cloud', label: '云朵' },
  { type: 'flower', label: '花朵' },
  { type: 'flag', label: '旗帜' },
  { type: 'check', label: '对勾' },
  { type: 'alert', label: '提醒' },
  { type: 'idea', label: '灯泡' },
  { type: 'rocket', label: '火箭' },
  { type: 'pin', label: '图钉' },
  { type: 'smile', label: '笑脸' }
];

const nodeTypes = {
  shapeNode: ShapeNode,
  textNode: TextNode,
  dateNode: DateNode,
  tableNode: TableNode,
  dailyReviewNode: DailyReviewNode,
  stickerNode: StickerNode
};

function App() {
  return (
    <Routes>
      <Route path="/" element={<DashboardPage />} />
      <Route path="/reviews/:reviewId" element={<EditorPage />} />
    </Routes>
  );
}

function DashboardPage() {
  const navigate = useNavigate();
  const [reviews, setReviews] = useState<ReviewSummary[]>([]);
  const [name, setName] = useState('');
  const [reviewStartTime, setReviewStartTime] = useState(getDefaultDateTime());
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    void loadReviews();
  }, []);

  const loadReviews = async () => {
    try {
      const data = await request<ReviewSummary[]>('/api/reviews');
      setReviews(data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '鍔犺浇澶嶇洏鍒楄〃澶辫触');
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setMessage('');
    try {
      const created = await request<ReviewSummary>('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          name,
          review_start_time: reviewStartTime,
          description
        })
      });
      navigate(`/reviews/${created.id}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '鍒涘缓澶嶇洏澶辫触');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-shell">
      <div className="dashboard-grid">
        <section className="hero-panel">
          <p className="eyebrow">Stock Replay Studio</p>
          <h1>复盘工作台</h1>
          <p className="hero-copy">创建一次复盘，把逻辑节点、文字备注、日期、表格和连接关系放进同一张画布。</p>
          <form className="review-form" onSubmit={handleSubmit}>
            <label>
              <span>复盘名称</span>
              <input value={name} onChange={(event) => setName(event.target.value)} required />
            </label>
            <label>
              <span>复盘时间</span>
              <input type="datetime-local" value={reviewStartTime} onChange={(event) => setReviewStartTime(event.target.value)} required />
            </label>
            <label>
              <span>描述</span>
              <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={5} />
            </label>
            <button className="primary-button" type="submit" disabled={submitting}>
              {submitting ? '创建中...' : '创建复盘'}
            </button>
          </form>
          {message ? <p className="status-line error">{message}</p> : null}
        </section>

        <section className="list-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Saved Sessions</p>
              <h2>已保存复盘</h2>
            </div>
            <button className="ghost-button" onClick={() => void loadReviews()}>
              刷新
            </button>
          </div>
          <div className="review-card-list">
            {reviews.length === 0 ? (
              <div className="empty-card">
                <p>还没有复盘，先创建一个。</p>
              </div>
            ) : (
              reviews.map((review) => (
                <article className="review-card" key={review.id}>
                  <div>
                    <p className="review-card-time">{formatDate(review.review_start_time)}</p>
                    <h3>{review.name}</h3>
                    <p>{review.description || '暂无描述'}</p>
                  </div>
                  <Link className="secondary-link" to={`/reviews/${review.id}`}>
                    进入编辑器
                  </Link>
                </article>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function EditorPage() {
  const params = useParams();
  const reviewId = Number(params.reviewId);
  const [review, setReview] = useState<ReviewDetail | null>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedTool, setSelectedTool] = useState<ToolMode>(null);
  const [selectedLevel, setSelectedLevel] = useState(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [attachToSelected, setAttachToSelected] = useState(true);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(3);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [flowInstance, setFlowInstance] = useState<ReactFlowInstance<FlowNode, Edge> | null>(null);
  const [hoveredCollapsedNodeId, setHoveredCollapsedNodeId] = useState<string | null>(null);
  const [nodeContextMenu, setNodeContextMenu] = useState<NodeContextMenu | null>(null);
  const [textColorPaletteOpen, setTextColorPaletteOpen] = useState(false);
  const [backgroundColorPaletteOpen, setBackgroundColorPaletteOpen] = useState(false);
  const [selectedTextTarget, setSelectedTextTarget] = useState<TextStyleTarget>('content');
  const [activeTextEdit, setActiveTextEdit] = useState<ActiveTextEdit | null>(null);
  const [textStyleDefaults, setTextStyleDefaults] = useState<TextStyleDefaults>(() => loadTextStyleDefaults());
  const [edgeColorPaletteOpen, setEdgeColorPaletteOpen] = useState(false);
  const [defaultEdgeColor, setDefaultEdgeColor] = useState(DEFAULT_EDGE_COLOR);
  const [defaultEdgeWidth, setDefaultEdgeWidth] = useState(DEFAULT_EDGE_WIDTH);
  const [drawings, setDrawings] = useState<DrawStroke[]>([]);
  const [drawColor, setDrawColor] = useState(DEFAULT_DRAW_COLOR);
  const [drawWidth, setDrawWidth] = useState(DEFAULT_DRAW_WIDTH);
  const [drawColorPaletteOpen, setDrawColorPaletteOpen] = useState(false);
  const [stickerPaletteOpen, setStickerPaletteOpen] = useState(false);
  const [selectedStickerType, setSelectedStickerType] = useState<StickerType>('sun');
  const [activeStroke, setActiveStroke] = useState<DrawStroke | null>(null);
  const [selectedDrawStrokeId, setSelectedDrawStrokeId] = useState<string | null>(null);
  const [isConnectingNodes, setIsConnectingNodes] = useState(false);
  const drawPointerIdRef = useRef<number | null>(null);
  const undoStackRef = useRef<CanvasSnapshot[]>([]);
  const redoStackRef = useRef<CanvasSnapshot[]>([]);
  const lastSnapshotRef = useRef<CanvasSnapshot | null>(null);
  const applyingHistoryRef = useRef(false);
  const autoSaveTimerRef = useRef<number | null>(null);
  const lastSavedCanvasKeyRef = useRef('');
  const currentViewportRef = useRef<ViewportState>(DEFAULT_VIEWPORT);
  const viewportAppliedReviewIdRef = useRef<number | null>(null);
  const composingInputRef = useRef(false);
  const copiedNodeRef = useRef<FlowNode | null>(null);

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );
  const selectedEdge = useMemo(
    () => edges.find((edge) => edge.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId]
  );
  const contextMenuNode = useMemo(
    () => nodes.find((node) => node.id === nodeContextMenu?.nodeId) ?? null,
    [nodeContextMenu?.nodeId, nodes]
  );
  const textStyleNode = useMemo(
    () => nodes.find((node) => node.id === (activeTextEdit?.nodeId ?? selectedNodeId)) ?? null,
    [activeTextEdit?.nodeId, nodes, selectedNodeId]
  );
  const activeTextTarget: TextStyleTarget =
    activeTextEdit?.target ??
    (textStyleNode?.data.nodeType === 'shape' || textStyleNode?.data.nodeType === 'table'
      ? selectedTextTarget
      : 'content');
  const textStyleToolbarNode = textStyleNode?.data.nodeType === 'sticker' ? null : textStyleNode;
  const activeTextStyle = textStyleToolbarNode
    ? (activeTextTarget === 'title' ? textStyleToolbarNode.data.titleStyle : textStyleToolbarNode.data.contentStyle)
    : (activeTextTarget === 'title' ? textStyleDefaults.title : textStyleDefaults.content);

  useEffect(() => {
    if (!Number.isFinite(reviewId)) {
      setStatusMessage('閺冪姵鏅ラ惃鍕�顦查�?ID');
      setLoading(false);
      return;
    }

    lastSavedCanvasKeyRef.current = '';
    viewportAppliedReviewIdRef.current = null;
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    let active = true;

    const loadReview = async () => {
      try {
        const detail = await request<ReviewDetail>(`/api/reviews/${reviewId}`);
        if (!active) {
          return;
        }
        setReview(detail);
        const savedViewport = detail.viewport ?? DEFAULT_VIEWPORT;
        currentViewportRef.current = savedViewport;
        setNodes(buildFlowNodes(detail));
        setEdges(buildFlowEdges(detail));
        setDrawings(hydrateDrawings(detail.viewport));
        undoStackRef.current = [];
        redoStackRef.current = [];
        lastSnapshotRef.current = null;
        setStatusMessage('');
      } catch (error) {
        if (!active) {
          return;
        }
        setStatusMessage(error instanceof Error ? error.message : '??????');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadReview();

    return () => {
      active = false;
    };
  }, [reviewId, setEdges, setNodes]);

  useEffect(() => {
    if (flowInstance && review && viewportAppliedReviewIdRef.current !== review.id) {
      viewportAppliedReviewIdRef.current = review.id;
      void flowInstance.setViewport(review.viewport ?? DEFAULT_VIEWPORT, { duration: 0 });
    }
  }, [flowInstance, review]);

  useEffect(() => {
    if (applyingHistoryRef.current || loading) {
      return;
    }
    const snapshot = {
      nodes: cloneNodes(nodes),
      edges: cloneEdges(edges),
      drawings: cloneDrawings(drawings)
    };
    if (lastSnapshotRef.current) {
      undoStackRef.current.push(lastSnapshotRef.current);
      if (undoStackRef.current.length > 80) {
        undoStackRef.current.shift();
      }
      redoStackRef.current = [];
    }
    lastSnapshotRef.current = snapshot;
  }, [drawings, edges, loading, nodes]);

  const applySnapshot = useCallback((snapshot: CanvasSnapshot) => {
    applyingHistoryRef.current = true;
    setNodes(cloneNodes(snapshot.nodes));
    setEdges(cloneEdges(snapshot.edges));
    setDrawings(cloneDrawings(snapshot.drawings));
    lastSnapshotRef.current = cloneSnapshot(snapshot);
    window.setTimeout(() => {
      applyingHistoryRef.current = false;
    }, 0);
  }, [setEdges, setNodes]);

  const undoCanvas = useCallback(() => {
    const current = lastSnapshotRef.current;
    let previous = undoStackRef.current.pop();
    while (previous && current && getHistoryKey(previous) === getHistoryKey(current)) {
      previous = undoStackRef.current.pop();
    }
    if (!previous) {
      return;
    }
    if (current) {
      redoStackRef.current.push(current);
    }
    applySnapshot(previous);
  }, [applySnapshot]);

  const redoCanvas = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (!next) {
      return;
    }
    if (lastSnapshotRef.current) {
      undoStackRef.current.push(lastSnapshotRef.current);
    }
    applySnapshot(next);
  }, [applySnapshot]);

  const childGraph = useMemo(() => {
    const graph: Record<string, string[]> = {};
    nodes.forEach((node) => {
      if (!node.data.parentKey) {
        return;
      }
      graph[node.data.parentKey] = [...(graph[node.data.parentKey] ?? []), node.id];
    });
    return graph;
  }, [nodes]);

  const childCountMap = useMemo(() => {
    const memo: Record<string, number> = {};
    const countChildren = (nodeId: string): number => {
      if (memo[nodeId] !== undefined) {
        return memo[nodeId];
      }
      const children = childGraph[nodeId] ?? [];
      memo[nodeId] = children.length + children.reduce((sum, childId) => sum + countChildren(childId), 0);
      return memo[nodeId];
    };
    nodes.forEach((node) => {
      countChildren(node.id);
    });
    return memo;
  }, [childGraph, nodes]);

  const hiddenNodeIds = useMemo(() => {
    const hidden = new Set<string>();
    const markDescendants = (nodeId: string) => {
      for (const childId of childGraph[nodeId] ?? []) {
        hidden.add(childId);
        markDescendants(childId);
      }
    };

    nodes.forEach((node) => {
      if (!node.data.collapsed) {
        return;
      }
      if (hoveredCollapsedNodeId === node.id) {
        return;
      }
      markDescendants(node.id);
    });
    return hidden;
  }, [childGraph, hoveredCollapsedNodeId, nodes]);

  const updateNodeField = useCallback((nodeId: string, field: 'title' | 'content', value: string) => {
    setNodes((current) =>
      current.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              data: {
                ...node.data,
                [field]: value,
                autoRemoveWhenBlank:
                  field === 'content' && value.trim()
                    ? false
                    : node.data.autoRemoveWhenBlank
              }
            }
          : node
      )
    );
  }, [setNodes]);

  const updateNodeCollapse = useCallback((nodeId: string) => {
    setNodes((current) =>
      current.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              data: {
                ...node.data,
                collapsed: !node.data.collapsed
              }
            }
          : node
      )
    );
  }, [setNodes]);

  const updateNodeLevel = useCallback((nodeId: string, level: number) => {
    setNodes((current) =>
      current.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              data: {
                ...node.data,
                level
              }
            }
          : node
      )
    );
  }, [setNodes]);

  const updateNodeSize = useCallback((nodeId: string, width: number, height: number) => {
    setNodes((current) =>
      current.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              style: {
                ...(node.style ?? {}),
                width,
                height
              },
              data: {
                ...node.data,
                width,
                height
              }
            }
          : node
      )
    );
  }, [setNodes]);

  const updateTableCell = useCallback((nodeId: string, rowIndex: number, colIndex: number, value: string) => {
    setNodes((current) =>
      current.map((node) => {
        if (node.id !== nodeId || !node.data.table) {
          return node;
        }
        const nextTable = {
          ...node.data.table,
          cells: {
            ...node.data.table.cells,
            [getCellKey(rowIndex, colIndex)]: value
          }
        };
        return {
          ...node,
          data: {
            ...node.data,
            table: nextTable
          }
        };
      })
    );
  }, [setNodes]);

  const updateTableMetric = useCallback((nodeId: string, dimension: 'row' | 'col', index: number, value: number) => {
    setNodes((current) =>
      current.map((node) => {
        if (node.id !== nodeId || !node.data.table) {
          return node;
        }
        const table = node.data.table;
        const safeValue = Math.max(32, value || 32);
        if (dimension === 'col') {
          const nextWidths = [...table.colWidths];
          nextWidths[index] = safeValue;
          return {
            ...node,
            data: {
              ...node.data,
              table: {
                ...table,
                colWidths: nextWidths
              }
            }
          };
        }
        const nextHeights = [...table.rowHeights];
        nextHeights[index] = safeValue;
        return {
          ...node,
          data: {
            ...node.data,
            table: {
              ...table,
              rowHeights: nextHeights
            }
          }
        };
      })
    );
  }, [setNodes]);

  const updateTableDimension = useCallback((nodeId: string, dimension: 'row' | 'col', action: TableDimensionAction, index: number) => {
    setNodes((current) =>
      current.map((node) => {
        if (node.id !== nodeId || !node.data.table) {
          return node;
        }
        const table = node.data.table;
        if (dimension === 'row') {
          if (action === 'delete' && table.rows <= 1) {
            return node;
          }
          const insertIndex = Math.min(Math.max(index, 0), table.rows);
          const deleteIndex = Math.min(Math.max(index, 0), table.rows - 1);
          const rows = action === 'insert' ? table.rows + 1 : table.rows - 1;
          const rowHeights = action === 'insert'
            ? [
                ...table.rowHeights.slice(0, insertIndex),
                table.rowHeights[Math.max(0, insertIndex - 1)] ?? 44,
                ...table.rowHeights.slice(insertIndex)
              ]
            : table.rowHeights.filter((_, rowIndex) => rowIndex !== deleteIndex);
          const nextCells = action === 'insert'
            ? insertTableRowCells(table.cells, insertIndex)
            : deleteTableRowCells(table.cells, deleteIndex);
          const nextHeight = Math.max(node.data.height, 168 + rows * 46);
          return {
            ...node,
            style: {
              ...(node.style ?? {}),
              height: nextHeight
            },
            data: {
              ...node.data,
              height: nextHeight,
              table: {
                ...table,
                rows,
                rowHeights,
                cells: nextCells
              }
            }
          };
        }
        if (action === 'delete' && table.cols <= 1) {
          return node;
        }
        const insertIndex = Math.min(Math.max(index, 0), table.cols);
        const deleteIndex = Math.min(Math.max(index, 0), table.cols - 1);
        const cols = action === 'insert' ? table.cols + 1 : table.cols - 1;
        const colWidths = action === 'insert'
          ? [
              ...table.colWidths.slice(0, insertIndex),
              table.colWidths[Math.max(0, insertIndex - 1)] ?? 160,
              ...table.colWidths.slice(insertIndex)
            ]
          : table.colWidths.filter((_, colIndex) => colIndex !== deleteIndex);
        const nextCells = action === 'insert'
          ? insertTableColCells(table.cells, insertIndex)
          : deleteTableColCells(table.cells, deleteIndex);
        const nextWidth = Math.max(node.data.width, 120 + colWidths.reduce((sum, width) => sum + width, 0));
        return {
          ...node,
          style: {
            ...(node.style ?? {}),
            width: nextWidth
          },
          data: {
            ...node.data,
            width: nextWidth,
            table: {
              ...table,
              cols,
              colWidths,
              cells: nextCells
            }
          }
        };
      })
    );
  }, [setNodes]);

  const updateNodeTextStyle = useCallback((nodeId: string, target: TextStyleTarget, value: Partial<TextStyle>) => {
    const richTextChange = applyRichTextSelectionStyle(value);
    if (activeTextEdit?.nodeId === nodeId && activeTextEdit.dailyReviewField) {
      setNodes((current) =>
        current.map((node) => {
          if (node.id !== nodeId || !node.data.dailyReview) {
            return node;
          }
          const review = node.data.dailyReview;
          const activeDate = review.activeDate;
          const records = review.records.map((record) => {
            if (record.date !== activeDate) {
              return record;
            }
            if (activeTextEdit.dailyReviewField === 'comment') {
              return {
                ...record,
                comment: richTextChange?.html ?? applyInlineTextStyle(record.comment, value)
              };
            }
            if (!activeTextEdit.dailyReviewStockId) {
              return record;
            }
            return {
              ...record,
              stocks: record.stocks.map((stock) => {
                if (stock.id !== activeTextEdit.dailyReviewStockId) {
                  return stock;
                }
                const key: 'name' | 'note' = activeTextEdit.dailyReviewField === 'stockName' ? 'name' : 'note';
                return {
                  ...stock,
                  [key]: richTextChange?.html ?? applyInlineTextStyle(stock[key], value)
                };
              })
            };
          });
          return {
            ...node,
            data: {
              ...node.data,
              dailyReview: {
                ...review,
                records
              }
            }
          };
        })
      );
      return;
    }
    if (richTextChange && activeTextEdit?.nodeId === nodeId) {
      setNodes((current) =>
        current.map((node) => {
          if (node.id !== nodeId) {
            return node;
          }
          if (
            activeTextEdit.rowIndex !== undefined &&
            activeTextEdit.colIndex !== undefined &&
            node.data.table
          ) {
            return {
              ...node,
              data: {
                ...node.data,
                table: {
                  ...node.data.table,
                  cells: {
                    ...node.data.table.cells,
                    [getCellKey(activeTextEdit.rowIndex, activeTextEdit.colIndex)]: richTextChange.html
                  }
                }
              }
            };
          }
          return {
            ...node,
            data: {
              ...node.data,
              [target]: richTextChange.html
            }
          };
        })
      );
      return;
    }
    setNodes((current) =>
      current.map((node) =>
        {
          if (node.id !== nodeId) {
            return node;
          }
          const nextStyle = normalizeTextStyle({
            ...(target === 'title' ? node.data.titleStyle : node.data.contentStyle),
            ...value
          });
          return {
            ...node,
            data: {
              ...node.data,
              textStyle: target === 'content' ? nextStyle : node.data.textStyle,
              titleStyle: target === 'title' ? nextStyle : node.data.titleStyle,
              contentStyle: target === 'content' ? nextStyle : node.data.contentStyle
            }
          };
        }
      )
    );
    setTextStyleDefaults((current) => {
      const next = {
        ...current,
        [target]: normalizeTextStyle({
          ...current[target],
          ...value
        })
      };
      saveTextStyleDefaults(next);
      return next;
    });
  }, [activeTextEdit, setNodes]);

  const updateNodeBackgroundColor = useCallback((nodeId: string, color: string) => {
    setNodes((current) =>
      current.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              data: {
                ...node.data,
                backgroundColor: color || undefined
              }
            }
          : node
      )
    );
  }, [setNodes]);

  const updateDailyReview = useCallback((nodeId: string, value: DailyReviewModel) => {
    setNodes((current) =>
      current.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              data: {
                ...node.data,
                dailyReview: cloneDailyReview(value),
                content: value.activeDate
              }
            }
          : node
      )
    );
  }, [setNodes]);

  const updateSelectedEdgeStyle = useCallback((value: { color?: string; width?: number; label?: string }) => {
    if (!selectedEdgeId) {
      return;
    }
    setEdges((current) =>
      current.map((edge) => {
        if (edge.id !== selectedEdgeId) {
          return edge;
        }
        const nextColor = value.color ?? String(edge.style?.stroke ?? defaultEdgeColor);
        const nextWidth = value.width ?? Number(edge.style?.strokeWidth ?? defaultEdgeWidth);
        const nextLabel = value.label ?? (typeof edge.label === 'string' ? edge.label : '');
        return {
          ...edge,
          label: nextLabel,
          labelBgPadding: nextLabel ? [8, 5] : undefined,
          labelBgBorderRadius: nextLabel ? 4 : undefined,
          labelBgStyle: nextLabel ? { fill: '#ffffff', fillOpacity: 0.96, stroke: '#d8e2df', strokeWidth: 1 } : undefined,
          labelStyle: nextLabel ? { fill: '#173439', fontSize: 12, fontWeight: 600 } : undefined,
          style: {
            ...(edge.style ?? {}),
            stroke: nextColor,
            strokeWidth: nextWidth
          }
        };
      })
    );
    if (value.color) {
      setDefaultEdgeColor(value.color);
    }
    if (value.width) {
      setDefaultEdgeWidth(value.width);
    }
  }, [defaultEdgeColor, defaultEdgeWidth, selectedEdgeId, setEdges]);

  const removeNode = useCallback((nodeId: string) => {
    setNodes((currentNodes) => {
      const removeIds = new Set<string>();
      const visit = (targetId: string) => {
        removeIds.add(targetId);
        currentNodes
          .filter((node) => node.data.parentKey === targetId)
          .forEach((node) => visit(node.id));
      };
      visit(nodeId);
      setEdges((currentEdges) =>
        currentEdges.filter((edge) => !removeIds.has(edge.source) && !removeIds.has(edge.target))
      );
      if (selectedNodeId && removeIds.has(selectedNodeId)) {
        setSelectedNodeId(null);
      }
      setActiveTextEdit((current) => (current && removeIds.has(current.nodeId) ? null : current));
      setNodeContextMenu(null);
      setSelectedEdgeId(null);
      return currentNodes.filter((node) => !removeIds.has(node.id));
    });
  }, [selectedNodeId, setEdges, setNodes]);

  const removeSelectedEdge = useCallback(() => {
    if (!selectedEdgeId) {
      return;
    }
    setEdges((currentEdges) => currentEdges.filter((edge) => edge.id !== selectedEdgeId));
    setSelectedEdgeId(null);
  }, [selectedEdgeId, setEdges]);

  const removeSelectedDrawStroke = useCallback(() => {
    if (!selectedDrawStrokeId) {
      return;
    }
    setDrawings((currentDrawings) => currentDrawings.filter((stroke) => stroke.id !== selectedDrawStrokeId));
    setSelectedDrawStrokeId(null);
  }, [selectedDrawStrokeId]);

  const handleInputFocus = useCallback((nodeId: string, target: TextStyleTarget, context?: Pick<ActiveTextEdit, 'dailyReviewField' | 'dailyReviewStockId'>) => {
    setSelectedNodeId(nodeId);
    setSelectedEdgeId(null);
    setSelectedDrawStrokeId(null);
    setNodeContextMenu(null);
    setSelectedTextTarget(target);
    setActiveTextEdit({ nodeId, target, ...context });
  }, []);

  const handleCellFocus = useCallback((nodeId: string, rowIndex: number, colIndex: number) => {
    setSelectedNodeId(nodeId);
    setSelectedEdgeId(null);
    setSelectedDrawStrokeId(null);
    setNodeContextMenu(null);
    setSelectedTextTarget('content');
    setActiveTextEdit({ nodeId, target: 'content', rowIndex, colIndex });
  }, []);

  const removeBlankAutoTextNode = useCallback((nodeId: string) => {
    setNodes((currentNodes) => {
      const target = currentNodes.find((node) => node.id === nodeId);
      if (!target || !target.data.autoRemoveWhenBlank || target.data.nodeType !== 'text' || target.data.content.trim()) {
        return currentNodes;
      }
      setEdges((currentEdges) => currentEdges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId));
      setSelectedNodeId((current) => (current === nodeId ? null : current));
      setActiveTextEdit((current) => (current?.nodeId === nodeId ? null : current));
      setNodeContextMenu((current) => (current?.nodeId === nodeId ? null : current));
      return currentNodes.filter((node) => node.id !== nodeId);
    });
  }, [setEdges, setNodes]);

  const copySelectedNode = useCallback(() => {
    if (!selectedNode) {
      return false;
    }
    copiedNodeRef.current = cloneNodes([selectedNode])[0];
    setStatusMessage(`宸插�嶅埗鍏冪礌锛�${getNodeContextTitle(selectedNode.data)}`);
    return true;
  }, [selectedNode]);

  const pasteCopiedNode = useCallback(() => {
    if (!copiedNodeRef.current) {
      return false;
    }
    const pastedNode = duplicateNode(copiedNodeRef.current);
    copiedNodeRef.current = cloneNodes([pastedNode])[0];
    setNodes((current) => [
      ...current.map((node) => ({ ...node, selected: false })),
      { ...pastedNode, selected: true }
    ]);
    setSelectedNodeId(pastedNode.id);
    setSelectedEdgeId(null);
    setSelectedDrawStrokeId(null);
    setNodeContextMenu(null);
    setStatusMessage(`宸茬矘璐村厓绱狅細${getNodeContextTitle(pastedNode.data)}`);
    return true;
  }, [setNodes]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || composingInputRef.current) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (isEditingElement(target)) {
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          redoCanvas();
        } else {
          undoCanvas();
        }
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') {
        if (copySelectedNode()) {
          event.preventDefault();
        }
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
        if (pasteCopiedNode()) {
          event.preventDefault();
        }
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selectedDrawStrokeId) {
          event.preventDefault();
          removeSelectedDrawStroke();
          return;
        }
        if (selectedEdgeId) {
          event.preventDefault();
          removeSelectedEdge();
        }
      }
    };

    const handleCopy = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (isEditingElement(target)) {
        return;
      }
      if (copySelectedNode()) {
        event.preventDefault();
        event.clipboardData?.setData('text/plain', getNodeContextTitle(selectedNode?.data ?? copiedNodeRef.current!.data));
      }
    };

    const handlePaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (isEditingElement(target)) {
        return;
      }
      if (pasteCopiedNode()) {
        event.preventDefault();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('copy', handleCopy, true);
    window.addEventListener('paste', handlePaste, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('copy', handleCopy, true);
      window.removeEventListener('paste', handlePaste, true);
    };
  }, [copySelectedNode, pasteCopiedNode, redoCanvas, removeSelectedDrawStroke, removeSelectedEdge, selectedDrawStrokeId, selectedEdgeId, selectedNode, undoCanvas]);

  const handleHoverChange = useCallback((nodeId: string, entering: boolean) => {
    setHoveredCollapsedNodeId((current) => {
      if (entering) {
        return nodeId;
      }
      return current === nodeId ? null : current;
    });
  }, []);

  const visibleNodes = useMemo(() => {
    return nodes.map((node) => ({
      ...node,
      data: {
        ...node.data,
        childCount: childCountMap[node.id] ?? 0,
        isHidden: hiddenNodeIds.has(node.id),
        showHandles: isConnectingNodes || node.selected === true || node.id === selectedNodeId,
        onFieldChange: updateNodeField,
        onToggleCollapse: updateNodeCollapse,
        onRemove: removeNode,
        onCellChange: updateTableCell,
        onTableMetricChange: updateTableMetric,
        onTableDimensionChange: updateTableDimension,
        onDailyReviewChange: updateDailyReview,
        onTextStyleChange: updateNodeTextStyle,
        onCellFocus: handleCellFocus,
        onResizeStop: updateNodeSize,
        onHoverChange: handleHoverChange,
        onCompositionChange: (composing: boolean) => {
          composingInputRef.current = composing;
          if (composing && autoSaveTimerRef.current) {
            window.clearTimeout(autoSaveTimerRef.current);
            autoSaveTimerRef.current = null;
          }
        },
        onInputFocus: handleInputFocus,
        onInputBlur: removeBlankAutoTextNode,
        autoFocusContent: node.data.autoFocusContent === true
      } satisfies CanvasNodeData
    }));
  }, [
    childCountMap,
    handleHoverChange,
    handleCellFocus,
    handleInputFocus,
    hiddenNodeIds,
    isConnectingNodes,
    removeBlankAutoTextNode,
    nodes,
    removeNode,
    updateNodeCollapse,
    updateNodeField,
    updateNodeSize,
    updateNodeTextStyle,
    updateDailyReview,
    updateTableCell,
    updateTableDimension,
    updateTableMetric
  ]);

  const visibleEdges = useMemo(() => {
    return edges.map((edge) => {
      const edgeHidden = hiddenNodeIds.has(edge.source) || hiddenNodeIds.has(edge.target);
      const isSelected = edge.id === selectedEdgeId;
      return {
        ...edge,
        selected: isSelected,
        style: {
          ...(edge.style ?? {}),
          opacity: edgeHidden ? 0 : 1,
          stroke: edge.style?.stroke ?? DEFAULT_EDGE_COLOR,
          strokeWidth: edge.style?.strokeWidth ?? DEFAULT_EDGE_WIDTH,
          transition: 'opacity 180ms ease'
        }
      };
    });
  }, [edges, hiddenNodeIds, selectedEdgeId]);

  const handleConnect = useCallback((connection: Connection) => {
    setEdges((current) =>
      addEdge(
        {
          ...connection,
          id: makeId('edge'),
          type: 'smoothstep',
          markerEnd: {
            type: MarkerType.ArrowClosed
          },
          selectable: true,
          style: {
            stroke: defaultEdgeColor,
            strokeWidth: defaultEdgeWidth
          }
        },
        current
      )
    );
  }, [defaultEdgeColor, defaultEdgeWidth, setEdges]);

  const finishActiveStroke = useCallback(() => {
    setActiveStroke((stroke) => {
      if (stroke && stroke.points.length > 1) {
        setDrawings((current) => [...current, stroke]);
      }
      return null;
    });
  }, []);

  const handleToolSelect = useCallback((nextTool: Exclude<ToolMode, null>) => {
    setSelectedTool((currentTool) => {
      const isSameTool =
        currentTool?.kind === nextTool.kind &&
        (currentTool.kind !== 'shape' ||
          ('shapeType' in currentTool && currentTool.shapeType === ('shapeType' in nextTool ? nextTool.shapeType : undefined))) &&
        (currentTool.kind !== 'sticker' ||
          ('stickerType' in currentTool && currentTool.stickerType === ('stickerType' in nextTool ? nextTool.stickerType : undefined)));
      if (isSameTool) {
        finishActiveStroke();
        return null;
      }
      if (currentTool?.kind === 'draw') {
        finishActiveStroke();
      }
      return nextTool;
    });
  }, [finishActiveStroke]);

  const handleToolbarClick = useCallback((event: React.MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, select, textarea, label, [contenteditable="true"], .color-picker-menu, .color-swatches, .split-tool, .sticker-palette')) {
      return;
    }
    finishActiveStroke();
    setSelectedTool(null);
  }, [finishActiveStroke]);

  useEffect(() => {
    window.addEventListener('mouseup', finishActiveStroke);
    return () => window.removeEventListener('mouseup', finishActiveStroke);
  }, [finishActiveStroke]);

  const handleDrawPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (selectedTool?.kind !== 'draw' || !flowInstance) {
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drawPointerIdRef.current = event.pointerId;
    const point = flowInstance.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setSelectedDrawStrokeId(null);
    setNodeContextMenu(null);
    setActiveStroke({
      id: makeId('draw'),
      color: drawColor,
      width: drawWidth,
      points: [point]
    });
  }, [drawColor, drawWidth, flowInstance, selectedTool]);

  const handleDrawPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (drawPointerIdRef.current !== event.pointerId || !flowInstance) {
      return;
    }
    const point = flowInstance.screenToFlowPosition({ x: event.clientX, y: event.clientY });
    setActiveStroke((stroke) => {
      if (!stroke) {
        return stroke;
      }
      const lastPoint = stroke.points[stroke.points.length - 1];
      if (lastPoint && Math.hypot(point.x - lastPoint.x, point.y - lastPoint.y) < 2) {
        return stroke;
      }
      return {
        ...stroke,
        points: [...stroke.points, point]
      };
    });
  }, [flowInstance]);

  const handleDrawPointerEnd = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (drawPointerIdRef.current !== event.pointerId) {
      return;
    }
    drawPointerIdRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    finishActiveStroke();
  }, [finishActiveStroke]);

  const handlePaneClick = useCallback((event: React.MouseEvent) => {
      if (selectedTool?.kind === 'draw') {
        return;
      }
      if (!selectedTool || !flowInstance) {
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
        setSelectedDrawStrokeId(null);
        setNodeContextMenu(null);
        setActiveTextEdit(null);
        return;
      }
      setNodeContextMenu(null);

    const position = flowInstance.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY
    });
    const parentNode = nodes.find((node) => node.id === selectedNodeId) ?? null;
    const level = selectedTool.kind === 'shape' ? selectedLevel : Math.min(parentNode?.data.level ?? selectedLevel, 3);
    const parentKey = attachToSelected && parentNode && (selectedTool.kind === 'dailyReview' || level > parentNode.data.level) ? parentNode.id : null;
    const nextNode = createNode(selectedTool, position, level, parentKey, tableRows, tableCols, textStyleDefaults);
    setNodes((current) => [...current, nextNode]);
    if (selectedTool.kind === 'dailyReview' && parentNode) {
      setEdges((current) =>
        addEdge(
          {
            id: makeId('edge'),
            source: parentNode.id,
            sourceHandle: 'bottom',
            target: nextNode.id,
            targetHandle: 'top',
            type: 'smoothstep',
            markerEnd: { type: MarkerType.ArrowClosed },
            selectable: true,
            style: {
              stroke: defaultEdgeColor,
              strokeWidth: defaultEdgeWidth
            }
          },
          current
        )
      );
    }
    setSelectedNodeId(nextNode.id);
    setSelectedEdgeId(null);
    setSelectedTool(null);
    setActiveTextEdit(nextNode.data.nodeType === 'sticker' ? null : { nodeId: nextNode.id, target: 'content' });
  }, [attachToSelected, defaultEdgeColor, defaultEdgeWidth, flowInstance, nodes, selectedLevel, selectedNodeId, selectedTool, setEdges, setNodes, tableCols, tableRows, textStyleDefaults]);

  const handleCanvasDoubleClick = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (selectedTool?.kind === 'draw' || !flowInstance) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (!target?.closest('.react-flow__pane')) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const position = flowInstance.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY
    });
    const nextNode = createNode({ kind: 'text' }, position, 1, null, tableRows, tableCols, textStyleDefaults, {
      autoFocusContent: true,
      autoRemoveWhenBlank: true
    });
    setNodes((current) => [...current, nextNode]);
    setSelectedNodeId(nextNode.id);
    setSelectedEdgeId(null);
    setSelectedDrawStrokeId(null);
    setNodeContextMenu(null);
    setActiveTextEdit({ nodeId: nextNode.id, target: 'content' });
  }, [flowInstance, selectedTool, setNodes, tableCols, tableRows, textStyleDefaults]);

  const handleSave = useCallback(async () => {
    if (!review) {
      return;
    }
    const canvasKey = getCanvasSaveKey(nodes, edges, drawings);
    setSaving(true);
    setStatusMessage('Saving...');
    try {
      const payload = {
        viewport: {
          ...currentViewportRef.current,
          drawings: cloneDrawings(activeStroke && activeStroke.points.length > 1 ? [...drawings, activeStroke] : drawings)
        },
        nodes: serializeNodes(nodes),
        edges: serializeEdges(edges),
        table_cells: serializeTableCells(nodes)
      };
      await request<ReviewDetail>(`/api/reviews/${review.id}/canvas`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      lastSavedCanvasKeyRef.current = canvasKey;
      setStatusMessage(`Saved at ${new Date().toLocaleTimeString('en-US', { hour12: false })}`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }, [activeStroke, drawings, edges, nodes, review]);

  useEffect(() => {
    if (loading || !review || composingInputRef.current) {
      return;
    }

    const canvasKey = getCanvasSaveKey(nodes, edges, drawings);
    if (!lastSavedCanvasKeyRef.current) {
      lastSavedCanvasKeyRef.current = canvasKey;
      return;
    }
    if (canvasKey === lastSavedCanvasKeyRef.current) {
      return;
    }

    setStatusMessage('Unsaved changes');
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      void handleSave();
    }, 800);

    return () => {
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [drawings, edges, handleSave, loading, nodes, review]);

  if (loading) {
    return <div className="page-shell loading-shell">????????...</div>;
  }

  if (!review) {
    return (
      <div className="page-shell loading-shell">
        <p>{statusMessage || '?????'}</p>
        <Link className="secondary-link" to="/">
          ????
        </Link>
      </div>
    );
  }

  return (
    <div className="editor-shell">
      <header className="editor-header">
        <div>
          <Link className="back-link" to="/">
            返回复盘列表
          </Link>
          <h1>{review.name}</h1>
          <p>{review.description || '空白复盘画布'}</p>
        </div>
        <div className="header-actions">
          <div className="status-pill">{statusMessage || 'Unsaved changes'}</div>
          <button className="primary-button" onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </header>

      <section className="toolbar-panel" onClick={handleToolbarClick}>
        <div className="toolbar-group">
          <span className="toolbar-label">元素</span>
          <button className={toolClass(selectedTool, 'shape', 'circle')} onClick={() => handleToolSelect({ kind: 'shape', shapeType: 'circle' })}>圆框</button>
          <button className={toolClass(selectedTool, 'shape', 'rect')} onClick={() => handleToolSelect({ kind: 'shape', shapeType: 'rect' })}>方框</button>
          <button className={toolClass(selectedTool, 'text')} onClick={() => handleToolSelect({ kind: 'text' })}>文字</button>
          <button className={toolClass(selectedTool, 'date')} onClick={() => handleToolSelect({ kind: 'date' })}>日期</button>
          <button className={toolClass(selectedTool, 'table')} onClick={() => handleToolSelect({ kind: 'table' })}>表格</button>
          <button className={toolClass(selectedTool, 'dailyReview')} onClick={() => handleToolSelect({ kind: 'dailyReview' })}>每日复盘</button>
          <div className="split-tool">
            <button
              className={toolClass(selectedTool, 'sticker', undefined, selectedStickerType)}
              onClick={() => handleToolSelect({ kind: 'sticker', stickerType: selectedStickerType })}
              type="button"
            >
              贴纸
            </button>
            <button
              aria-label="选择贴纸"
              className="tool-button icon-button sticker-menu-button"
              onClick={() => setStickerPaletteOpen((open) => !open)}
              type="button"
            >
              ▾
            </button>
            {stickerPaletteOpen ? (
              <div className="sticker-palette" aria-label="贴纸图标">
                {STICKER_OPTIONS.map((sticker) => (
                  <button
                    aria-label={sticker.label}
                    className={`sticker-option ${selectedStickerType === sticker.type ? 'active' : ''}`}
                    key={sticker.type}
                    onClick={() => {
                      setSelectedStickerType(sticker.type);
                      setSelectedTool({ kind: 'sticker', stickerType: sticker.type });
                      setStickerPaletteOpen(false);
                    }}
                    title={sticker.label}
                    type="button"
                  >
                    <StickerShape type={sticker.type} />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <button className={toolClass(selectedTool, 'draw')} onClick={() => handleToolSelect({ kind: 'draw' })}>画笔</button>
        </div>

        <div className="toolbar-group compact">
          <span className="toolbar-label">表格</span>
          <label className="toolbar-dimension">
            <span>行</span>
            <input type="number" min={1} value={tableRows} onChange={(event) => setTableRows(Math.max(1, Number(event.target.value) || 1))} />
          </label>
          <label className="toolbar-dimension">
            <span>列</span>
            <input type="number" min={1} value={tableCols} onChange={(event) => setTableCols(Math.max(1, Number(event.target.value) || 1))} />
          </label>
        </div>

        <div className="toolbar-group compact toolbar-history-text-row">
          <button aria-label="撤销" className="tool-button icon-button history-button" onClick={undoCanvas} title="撤销" type="button">↶</button>
          <button aria-label="重做" className="tool-button icon-button history-button" onClick={redoCanvas} title="重做" type="button">↷</button>
          {textStyleToolbarNode ? (
            <>
              <span className="toolbar-label">文字</span>
              {(textStyleToolbarNode.data.nodeType === 'shape' || textStyleToolbarNode.data.nodeType === 'table') ? (
                <div className="toolbar-segment" aria-label="文字区域">
                  <button
                    className={`tool-button ${activeTextTarget === 'title' ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedTextTarget('title');
                      setActiveTextEdit((current) => current ? { ...current, target: 'title' } : current);
                    }}
                    type="button"
                  >
                    标题
                  </button>
                  <button
                    className={`tool-button ${activeTextTarget === 'content' ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedTextTarget('content');
                      setActiveTextEdit((current) => current ? { ...current, target: 'content' } : current);
                    }}
                    type="button"
                  >
                    内容
                  </button>
                </div>
              ) : null}
              <input
                aria-label="文字大小"
                type="number"
                min={MIN_FONT_SIZE}
                max={MAX_FONT_SIZE}
                value={activeTextStyle.fontSize}
                onChange={(event) => updateNodeTextStyle(textStyleToolbarNode.id, activeTextTarget, { fontSize: Number(event.target.value) })}
              />
              <div className="color-picker-menu">
                <button
                  aria-label="文字颜色"
                  className="color-menu-trigger"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => setTextColorPaletteOpen((open) => !open)}
                  style={{ backgroundColor: activeTextStyle.color }}
                  type="button"
                />
                {textColorPaletteOpen ? (
                  <div className="color-swatches" aria-label="常用文字颜色">
                    {COMMON_TEXT_COLORS.map((color) => (
                      <button
                        aria-label={`选择颜色 ${color}`}
                        className="color-swatch"
                        key={color}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          updateNodeTextStyle(textStyleToolbarNode.id, activeTextTarget, { color });
                          setTextColorPaletteOpen(false);
                        }}
                        style={{ backgroundColor: color }}
                        type="button"
                      />
                    ))}
                  </div>
                ) : null}
              </div>
              {textStyleToolbarNode.data.nodeType !== 'text' && textStyleToolbarNode.data.nodeType !== 'sticker' ? (
                <div className="color-picker-menu">
                  <button
                    aria-label="背景颜色"
                    className="color-menu-trigger background-color-trigger"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setBackgroundColorPaletteOpen((open) => !open)}
                    style={{ backgroundColor: textStyleToolbarNode.data.backgroundColor || '#ffffff' }}
                    type="button"
                  />
                  {backgroundColorPaletteOpen ? (
                    <div className="color-swatches" aria-label="常用背景颜色">
                      {COMMON_BACKGROUND_COLORS.map((color) => (
                        <button
                          aria-label={color ? `选择背景 ${color}` : '清除背景颜色'}
                          className={`color-swatch ${color ? '' : 'empty-swatch'}`}
                          key={color || 'transparent'}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            updateNodeBackgroundColor(textStyleToolbarNode.id, color);
                            setBackgroundColorPaletteOpen(false);
                          }}
                          style={{ backgroundColor: color || '#ffffff' }}
                          type="button"
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        <div className="toolbar-group compact">
          <span className="toolbar-label">画笔</span>
          <div className="color-picker-menu">
            <button
              aria-label="画笔颜色"
              className="color-menu-trigger"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setDrawColorPaletteOpen((open) => !open)}
              style={{ backgroundColor: drawColor }}
              type="button"
            />
            {drawColorPaletteOpen ? (
              <div className="color-swatches" aria-label="常用画笔颜色">
                {COMMON_TEXT_COLORS.map((color) => (
                  <button
                    aria-label={`选择颜色 ${color}`}
                    className="color-swatch"
                    key={color}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setDrawColor(color);
                      setDrawColorPaletteOpen(false);
                    }}
                    style={{ backgroundColor: color }}
                    type="button"
                  />
                ))}
              </div>
            ) : null}
          </div>
          <select aria-label="画笔粗细" value={drawWidth} onChange={(event) => setDrawWidth(Number(event.target.value))}>
            {DRAW_WIDTH_OPTIONS.map((width) => (
              <option key={width} value={width}>{width}px</option>
            ))}
          </select>
        </div>

        <label className="toolbar-switch">
          <input type="checkbox" checked={attachToSelected} onChange={(event) => setAttachToSelected(event.target.checked)} />
          <span>创建时继承所选节点层级关系</span>
        </label>

        {selectedNode ? (
          <div className="toolbar-hint">当前选中：<strong>{getNodeContextTitle(selectedNode.data) || selectedNode.id}</strong></div>
        ) : (
          <div className="toolbar-hint">双击画布可快速创建文字；也可以先点工具，再在空白处创建元素。</div>
        )}
      </section>

      <div className="canvas-stage">
        <ReactFlow<FlowNode, Edge>
          nodes={visibleNodes}
          edges={visibleEdges}
          nodeTypes={nodeTypes as any}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={handleConnect}
          onConnectStart={() => setIsConnectingNodes(true)}
          onConnectEnd={() => setIsConnectingNodes(false)}
          onPaneClick={handlePaneClick}
          onDoubleClick={handleCanvasDoubleClick}
          onNodeClick={(_, node) => {
            setSelectedNodeId(node.id);
            setSelectedEdgeId(null);
            setSelectedDrawStrokeId(null);
            setNodeContextMenu(null);
            setActiveTextEdit(null);
          }}
          onNodeContextMenu={(event, node) => {
            event.preventDefault();
            setSelectedNodeId(node.id);
            setSelectedEdgeId(null);
            setSelectedDrawStrokeId(null);
            setNodeContextMenu({ nodeId: node.id, mode: 'main' });
          }}
          onEdgeClick={(_, edge) => {
            setSelectedEdgeId(edge.id);
            setSelectedNodeId(null);
            setSelectedDrawStrokeId(null);
            setNodeContextMenu(null);
            setActiveTextEdit(null);
          }}
          onSelectionChange={({ nodes: selectedNodes, edges: selectedEdges }) => {
            const nextSelectedNodeId = selectedNodes[0]?.id ?? null;
            setSelectedNodeId((current) => activeTextEdit?.nodeId ?? nextSelectedNodeId ?? current);
            setSelectedEdgeId(selectedNodes.length ? null : (selectedEdges[0]?.id ?? null));
            if (selectedNodes.length || selectedEdges.length) {
              setSelectedDrawStrokeId(null);
            }
          }}
          onInit={setFlowInstance}
          onMoveEnd={(_, viewport) => {
            currentViewportRef.current = viewport;
          }}
          selectionKeyCode="Space"
          selectionOnDrag={false}
          panActivationKeyCode={null}
          panOnDrag={selectedTool?.kind === 'draw' ? false : true}
          edgesFocusable
          edgesReconnectable
          connectionMode={ConnectionMode.Loose}
          deleteKeyCode={['Backspace', 'Delete']}
          defaultEdgeOptions={{
            type: 'smoothstep',
            markerEnd: {
              type: MarkerType.ArrowClosed
            },
            selectable: true,
            focusable: true,
            interactionWidth: 24
          }}
          zoomOnDoubleClick={false}
          fitView
          minZoom={0.2}
          maxZoom={1.8}
        >
          <MiniMap pannable zoomable nodeStrokeWidth={3} maskColor="rgba(23, 32, 39, 0.12)" />
          <Controls />
          <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#9ab7ad" />
          <ViewportPortal>
            <svg className="draw-layer">
              {drawings.map((stroke) => {
                const isSelected = stroke.id === selectedDrawStrokeId;
                const points = stroke.points.map((point) => `${point.x},${point.y}`).join(' ');
                return (
                  <g key={stroke.id} className={isSelected ? 'draw-stroke selected' : 'draw-stroke'}>
                    {isSelected ? (
                      <polyline
                        className="draw-stroke-selection"
                        fill="none"
                        points={points}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={stroke.width + 8}
                      />
                    ) : null}
                    <polyline
                      fill="none"
                      points={points}
                      stroke={stroke.color}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={stroke.width}
                    />
                    <polyline
                      className="draw-stroke-hit"
                      fill="none"
                      points={points}
                      stroke="transparent"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={Math.max(stroke.width + 12, 16)}
                      onClick={(event) => {
                        event.stopPropagation();
                        setSelectedDrawStrokeId(stroke.id);
                        setSelectedNodeId(null);
                        setSelectedEdgeId(null);
                        setNodeContextMenu(null);
                      }}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                      }}
                    />
                  </g>
                );
              })}
              {activeStroke ? (
                <polyline
                  fill="none"
                  points={activeStroke.points.map((point) => `${point.x},${point.y}`).join(' ')}
                  stroke={activeStroke.color}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={activeStroke.width}
                />
              ) : null}
            </svg>
          </ViewportPortal>
          {nodeContextMenu && contextMenuNode ? (
            <ViewportPortal>
              <div
                className={`node-context-menu ${nodeContextMenu.mode === 'tableSize' ? 'table-size-mode' : ''}`}
                onClick={stopInputPointerEvent}
                onMouseDown={stopInputPointerEvent}
                onPointerDown={stopInputPointerEvent}
                style={{
                  left: contextMenuNode.position.x + contextMenuNode.data.width + 16,
                  top: contextMenuNode.position.y
                }}
              >
                <div className="context-menu-title">{getNodeContextTitle(contextMenuNode.data)}</div>
                <div className="context-menu-row">
                  <span>层级</span>
                  {[1, 2, 3].map((level) => (
                    <button
                      className={contextMenuNode.data.level === level ? 'active' : ''}
                      key={level}
                      onClick={() => {
                        updateNodeLevel(contextMenuNode.id, level);
                        setSelectedLevel(level);
                        setNodeContextMenu(null);
                      }}
                      type="button"
                    >
                      L{level}
                    </button>
                  ))}
                </div>
                {(childCountMap[contextMenuNode.id] ?? 0) > 0 ? (
                  <button className="context-menu-button" onClick={() => updateNodeCollapse(contextMenuNode.id)} type="button">
                    {contextMenuNode.data.collapsed ? `展开 ${childCountMap[contextMenuNode.id] ?? 0}` : `收起 ${childCountMap[contextMenuNode.id] ?? 0}`}
                  </button>
                ) : null}
                {contextMenuNode.data.nodeType === 'table' && contextMenuNode.data.table ? (
                  nodeContextMenu.mode === 'tableSize' ? (
                    <div className="table-size-editor">
                      <button
                        className="context-menu-button"
                        onClick={() => setNodeContextMenu({ ...nodeContextMenu, mode: 'main' })}
                        type="button"
                      >
                        返回表格功能
                      </button>
                      <div className="context-menu-section-title">列宽</div>
                      <div className="metric-row context-metric-row">
                        {contextMenuNode.data.table.colWidths.map((width, index) => (
                          <label key={`menu-col-${index}`}>
                            C{index + 1}
                            <input
                              className="nodrag"
                              onPointerDown={stopInputPointerEvent}
                              onMouseDown={stopInputPointerEvent}
                              type="number"
                              min={32}
                              value={width}
                              onChange={(event) => dataNumberChange(event, (value) => updateTableMetric(contextMenuNode.id, 'col', index, value))}
                            />
                          </label>
                        ))}
                      </div>
                      <div className="context-menu-section-title">行高</div>
                      <div className="metric-row context-metric-row">
                        {contextMenuNode.data.table.rowHeights.map((height, index) => (
                          <label key={`menu-row-${index}`}>
                            R{index + 1}
                            <input
                              className="nodrag"
                              onPointerDown={stopInputPointerEvent}
                              onMouseDown={stopInputPointerEvent}
                              type="number"
                              min={32}
                              value={height}
                              onChange={(event) => dataNumberChange(event, (value) => updateTableMetric(contextMenuNode.id, 'row', index, value))}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="table-context-actions">
                      <button className="context-menu-button" onClick={() => updateTableDimension(contextMenuNode.id, 'row', 'insert', contextMenuNode.data.table?.rows ?? 0)} type="button">
                        新增行
                      </button>
                      <button className="context-menu-button" onClick={() => updateTableDimension(contextMenuNode.id, 'row', 'delete', Math.max(0, (contextMenuNode.data.table?.rows ?? 1) - 1))} type="button">
                        删除行
                      </button>
                      <button className="context-menu-button" onClick={() => updateTableDimension(contextMenuNode.id, 'col', 'insert', contextMenuNode.data.table?.cols ?? 0)} type="button">
                        新增列
                      </button>
                      <button className="context-menu-button" onClick={() => updateTableDimension(contextMenuNode.id, 'col', 'delete', Math.max(0, (contextMenuNode.data.table?.cols ?? 1) - 1))} type="button">
                        删除列
                      </button>
                      <button
                        className="context-menu-button"
                        onClick={() => setNodeContextMenu({ ...nodeContextMenu, mode: 'tableSize' })}
                        type="button"
                      >
                        调整宽高
                      </button>
                    </div>
                  )
                ) : null}
                <button
                  className="context-menu-button danger"
                  onClick={() => {
                    removeNode(contextMenuNode.id);
                    setNodeContextMenu(null);
                  }}
                  type="button"
                >
                  删除
                </button>
              </div>
            </ViewportPortal>
          ) : null}
        </ReactFlow>
        {selectedTool?.kind === 'draw' ? (
          <div
            className="draw-hit-layer"
            onPointerCancel={handleDrawPointerEnd}
            onPointerDown={handleDrawPointerDown}
            onPointerMove={handleDrawPointerMove}
            onPointerUp={handleDrawPointerEnd}
          />
        ) : null}
      </div>
    </div>
  );
}

function DraftTextarea({
  value,
  textStyle,
  onCommit,
  onFocusInput,
  onBlurInput,
  onCompositionChange,
  className,
  rows,
  autoFocus
}: {
  value: string;
  textStyle: TextStyle;
  onCommit: (value: string) => void;
  onFocusInput: () => void;
  onBlurInput?: () => void;
  onCompositionChange: (composing: boolean) => void;
  className: string;
  rows?: number;
  autoFocus?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  const composingRef = useRef(false);
  const lastExternalValueRef = useRef(value);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!composingRef.current && value !== lastExternalValueRef.current) {
      lastExternalValueRef.current = value;
      setDraft(value);
    }
  }, [value]);

  useEffect(() => {
    if (!autoFocus || !inputRef.current) {
      return;
    }
    const textarea = inputRef.current;
    window.setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    }, 0);
  }, [autoFocus]);

  return (
    <textarea
      {...getTextInputProps(textStyle)}
      ref={inputRef}
      className={className}
      rows={rows}
      value={draft}
      onChange={(event) => {
        const nextValue = event.target.value;
        setDraft(nextValue);
        if (!composingRef.current) {
          onCommit(nextValue);
        }
      }}
      onCompositionStart={() => {
        composingRef.current = true;
        onCompositionChange(true);
      }}
      onCompositionEnd={(event) => {
        const nextValue = event.currentTarget.value;
        composingRef.current = false;
        lastExternalValueRef.current = nextValue;
        setDraft(nextValue);
        onCompositionChange(false);
        onCommit(nextValue);
      }}
      onFocus={onFocusInput}
      onBlur={onBlurInput}
    />
  );
}

function RichTextEditor({
  value,
  textStyle,
  onCommit,
  onFocusInput,
  onBlurInput,
  onCompositionChange,
  className,
  autoFocus
}: {
  value: string;
  textStyle: TextStyle;
  onCommit: (value: string) => void;
  onFocusInput: () => void;
  onBlurInput?: () => void;
  onCompositionChange: (composing: boolean) => void;
  className: string;
  autoFocus?: boolean;
}) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const composingRef = useRef(false);
  const lastExternalValueRef = useRef(value);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || composingRef.current || value === lastExternalValueRef.current) {
      return;
    }
    lastExternalValueRef.current = value;
    if (editor.innerHTML !== value) {
      editor.innerHTML = value;
    }
  }, [value]);

  useEffect(() => {
    if (!autoFocus || !editorRef.current) {
      return;
    }
    const editor = editorRef.current;
    window.setTimeout(() => {
      editor.focus();
      placeCaretAtEnd(editor);
    }, 0);
  }, [autoFocus]);

  const commit = useCallback(() => {
    const editor = editorRef.current;
    if (!editor || composingRef.current) {
      return;
    }
    const nextValue = normalizeEditableHtml(editor);
    lastExternalValueRef.current = nextValue;
    onCommit(nextValue);
  }, [onCommit]);

  return (
    <div
      {...getTextInputProps(textStyle)}
      ref={editorRef}
      className={`${className} rich-text-editor`}
      contentEditable
      suppressContentEditableWarning
      dangerouslySetInnerHTML={{ __html: value }}
      onInput={commit}
      onCompositionStart={() => {
        composingRef.current = true;
        onCompositionChange(true);
      }}
      onCompositionEnd={() => {
        composingRef.current = false;
        onCompositionChange(false);
        commit();
      }}
      onFocus={onFocusInput}
      onBlur={() => {
        commit();
        onBlurInput?.();
      }}
    />
  );
}

function DraftInput({
  value,
  textStyle,
  onCommit,
  onFocusInput,
  onBlurInput,
  onCompositionChange,
  className,
  inputMode,
  pattern
}: {
  value: string;
  textStyle: TextStyle;
  onCommit: (value: string) => void;
  onFocusInput: () => void;
  onBlurInput?: () => void;
  onCompositionChange: (composing: boolean) => void;
  className: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  pattern?: string;
}) {
  const [draft, setDraft] = useState(value);
  const composingRef = useRef(false);
  const lastExternalValueRef = useRef(value);

  useEffect(() => {
    if (!composingRef.current && value !== lastExternalValueRef.current) {
      lastExternalValueRef.current = value;
      setDraft(value);
    }
  }, [value]);

  return (
    <input
      {...getTextInputProps(textStyle)}
      className={className}
      inputMode={inputMode}
      pattern={pattern}
      value={draft}
      onChange={(event) => {
        const nextValue = event.target.value;
        setDraft(nextValue);
        if (!composingRef.current) {
          onCommit(nextValue);
        }
      }}
      onCompositionStart={() => {
        composingRef.current = true;
        onCompositionChange(true);
      }}
      onCompositionEnd={(event) => {
        const nextValue = event.currentTarget.value;
        composingRef.current = false;
        lastExternalValueRef.current = nextValue;
        setDraft(nextValue);
        onCompositionChange(false);
        onCommit(nextValue);
      }}
      onFocus={onFocusInput}
      onBlur={onBlurInput}
    />
  );
}

function ShapeNode({ id, data, selected }: NodeProps<RenderNode>) {
  const hasTopline = data.childCount > 0;
  return (
    <div
      className={`canvas-node shape-node ${data.shapeType} level-${data.level} ${selected ? 'selected' : ''} ${data.showHandles ? 'handles-visible' : ''} ${data.isHidden ? 'node-hidden' : ''}`}
      style={data.backgroundColor ? { background: data.backgroundColor } : undefined}
      onMouseEnter={() => data.onHoverChange(id, true)}
      onMouseLeave={() => data.onHoverChange(id, false)}
    >
      <NodeResizer isVisible={selected} minWidth={180} minHeight={110} keepAspectRatio={false} onResizeEnd={(_, params: any) => data.onResizeStop(id, params.width, params.height)} />
      <NodeHandles />
      {hasTopline ? (
        <div className="node-topline">
          <button className="node-chip" onClick={() => data.onToggleCollapse(id)}>
            {data.collapsed ? `?? ${data.childCount}` : `?? ${data.childCount}`}
          </button>
        </div>
      ) : null}
      <RichTextEditor
        className="node-title-input nodrag"
        value={data.title}
        textStyle={data.titleStyle}
        onCommit={(value) => data.onFieldChange(id, 'title', value)}
        onFocusInput={() => data.onInputFocus(id, 'title')}
        onBlurInput={() => data.onInputBlur(id)}
        onCompositionChange={data.onCompositionChange}
      />
      <RichTextEditor
        className="node-textarea nodrag"
        value={data.content}
        textStyle={data.contentStyle}
        onCommit={(value) => data.onFieldChange(id, 'content', value)}
        onFocusInput={() => data.onInputFocus(id, 'content')}
        onBlurInput={() => data.onInputBlur(id)}
        onCompositionChange={data.onCompositionChange}
      />
    </div>
  );
}

function TextNode({ id, data, selected }: NodeProps<RenderNode>) {
  return (
    <div
      className={`canvas-node text-node ${selected ? 'selected' : ''} ${data.showHandles ? 'handles-visible' : ''} ${data.isHidden ? 'node-hidden' : ''}`}
      onMouseEnter={() => data.onHoverChange(id, true)}
      onMouseLeave={() => data.onHoverChange(id, false)}
    >
      <NodeResizer isVisible={selected} minWidth={32} minHeight={24} keepAspectRatio={false} onResizeEnd={(_, params: any) => data.onResizeStop(id, params.width, params.height)} />
      <NodeHandles />
      <RichTextEditor
        className="node-textarea nodrag"
        value={data.content}
        textStyle={data.contentStyle}
        onCommit={(value) => data.onFieldChange(id, 'content', value)}
        onFocusInput={() => data.onInputFocus(id, 'content')}
        onBlurInput={() => data.onInputBlur(id)}
        autoFocus={data.autoFocusContent}
        onCompositionChange={data.onCompositionChange}
      />
    </div>
  );
}

function DateNode({ id, data, selected }: NodeProps<RenderNode>) {
  return (
    <div
      className={`canvas-node date-node ${selected ? 'selected' : ''} ${data.showHandles ? 'handles-visible' : ''} ${data.isHidden ? 'node-hidden' : ''}`}
      style={data.backgroundColor ? { background: data.backgroundColor } : undefined}
      onMouseEnter={() => data.onHoverChange(id, true)}
      onMouseLeave={() => data.onHoverChange(id, false)}
    >
      <NodeResizer isVisible={selected} minWidth={190} minHeight={92} keepAspectRatio={false} onResizeEnd={(_, params: any) => data.onResizeStop(id, params.width, params.height)} />
      <NodeHandles />
      <DraftInput
        className="date-input nodrag"
        inputMode="numeric"
        pattern="\d{4}-\d{2}-\d{2}"
        value={normalizeDateValue(data.content)}
        textStyle={data.contentStyle}
        onCommit={(value) => data.onFieldChange(id, 'content', value)}
        onFocusInput={() => data.onInputFocus(id, 'content')}
        onBlurInput={() => data.onInputBlur(id)}
        onCompositionChange={data.onCompositionChange}
      />
    </div>
  );
}

function TableNode({ id, data, selected }: NodeProps<RenderNode>) {
  const table = data.table ?? createEmptyTable(2, 2);
  const tableTitle = getVisibleTableTitle(data.title);
  const [selectedTableArea, setSelectedTableArea] = useState<{ dimension: 'row' | 'col'; index: number } | null>(null);
  const [tableMenu, setTableMenu] = useState<{ dimension: 'row' | 'col'; index: number; x: number; y: number } | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);

  const selectTableArea = (dimension: 'row' | 'col', index: number) => {
    setSelectedTableArea({ dimension, index });
    setTableMenu(null);
  };

  const openTableMenu = (event: React.MouseEvent, dimension: 'row' | 'col', index: number) => {
    event.preventDefault();
    event.stopPropagation();
    const containerRect = tableScrollRef.current?.getBoundingClientRect();
    const targetRect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = containerRect ? targetRect.left - containerRect.left + tableScrollRef.current!.scrollLeft + targetRect.width + 6 : 0;
    const y = containerRect ? targetRect.top - containerRect.top + tableScrollRef.current!.scrollTop : 0;
    setSelectedTableArea({ dimension, index });
    setTableMenu({ dimension, index, x, y });
  };

  const closeTableMenu = () => setTableMenu(null);

  return (
    <div
      className={`canvas-node table-node ${selected ? 'selected' : ''} ${data.showHandles ? 'handles-visible' : ''} ${data.isHidden ? 'node-hidden' : ''}`}
      style={data.backgroundColor ? { background: data.backgroundColor } : undefined}
      onMouseEnter={() => data.onHoverChange(id, true)}
      onMouseLeave={() => data.onHoverChange(id, false)}
    >
      <NodeResizer isVisible={selected} minWidth={360} minHeight={220} keepAspectRatio={false} onResizeEnd={(_, params: any) => data.onResizeStop(id, params.width, params.height)} />
      <NodeHandles />
      <RichTextEditor
        className="node-title-input nodrag"
        value={tableTitle}
        textStyle={data.titleStyle}
        onCommit={(value) => data.onFieldChange(id, 'title', value)}
        onFocusInput={() => data.onInputFocus(id, 'title')}
        onBlurInput={() => data.onInputBlur(id)}
        onCompositionChange={data.onCompositionChange}
      />

      <div className="table-scroll" ref={tableScrollRef} onWheel={handleScrollableWheel}>
        <table className="table-grid">
          <thead>
            <tr>
              <th className="table-corner-cell" />
              {Array.from({ length: table.cols }).map((_, colIndex) => (
                <th
                  className={`table-col-header ${selectedTableArea?.dimension === 'col' && selectedTableArea.index === colIndex ? 'selected' : ''}`}
                  key={`col-header-${colIndex}`}
                  onClick={() => selectTableArea('col', colIndex)}
                  onContextMenu={(event) => openTableMenu(event, 'col', colIndex)}
                  style={{ width: table.colWidths[colIndex] ?? 160 }}
                >
                  {getSpreadsheetColumnName(colIndex)}
                  <button
                    aria-label={`在 ${getSpreadsheetColumnName(colIndex)} 列后新增列`}
                    className="table-insert-control table-insert-col"
                    onClick={(event) => {
                      event.stopPropagation();
                      data.onTableDimensionChange(id, 'col', 'insert', colIndex + 1);
                    }}
                    type="button"
                  >
                    +
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: table.rows }).map((_, rowIndex) => (
              <tr key={rowIndex}>
                <th
                  className={`table-row-header ${selectedTableArea?.dimension === 'row' && selectedTableArea.index === rowIndex ? 'selected' : ''}`}
                  onClick={() => selectTableArea('row', rowIndex)}
                  onContextMenu={(event) => openTableMenu(event, 'row', rowIndex)}
                  style={{ height: table.rowHeights[rowIndex] ?? 44 }}
                >
                  {rowIndex + 1}
                  <button
                    aria-label={`在第 ${rowIndex + 1} 行后新增行`}
                    className="table-insert-control table-insert-row"
                    onClick={(event) => {
                      event.stopPropagation();
                      data.onTableDimensionChange(id, 'row', 'insert', rowIndex + 1);
                    }}
                    type="button"
                  >
                    +
                  </button>
                </th>
                {Array.from({ length: table.cols }).map((__, colIndex) => (
                  <td
                    className={`${selectedTableArea?.dimension === 'row' && selectedTableArea.index === rowIndex ? 'selected-row' : ''} ${selectedTableArea?.dimension === 'col' && selectedTableArea.index === colIndex ? 'selected-col' : ''}`}
                    key={`${rowIndex}-${colIndex}`}
                    style={{
                      width: table.colWidths[colIndex] ?? 160,
                      height: table.rowHeights[rowIndex] ?? 44
                    }}
                  >
                    <RichTextEditor
                      className="nodrag"
                      value={table.cells[getCellKey(rowIndex, colIndex)] ?? ''}
                      textStyle={data.contentStyle}
                      onCommit={(value) => data.onCellChange(id, rowIndex, colIndex, value)}
                      onFocusInput={() => data.onCellFocus(id, rowIndex, colIndex)}
                      onBlurInput={() => data.onInputBlur(id)}
                      onCompositionChange={data.onCompositionChange}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <button
          aria-label="新增第一行"
          className="table-insert-control table-insert-first-row"
          onClick={() => data.onTableDimensionChange(id, 'row', 'insert', 0)}
          type="button"
        >
          +
        </button>
        <button
          aria-label="新增第一列"
          className="table-insert-control table-insert-first-col"
          onClick={() => data.onTableDimensionChange(id, 'col', 'insert', 0)}
          type="button"
        >
          +
        </button>
        {tableMenu ? (
          <div
            className="table-selection-menu"
            style={{ left: tableMenu.x, top: tableMenu.y }}
            onMouseDown={stopInputPointerEvent}
            onClick={stopInputPointerEvent}
          >
            <button
              className="context-menu-button danger"
              onClick={() => {
                data.onTableDimensionChange(id, tableMenu.dimension, 'delete', tableMenu.index);
                setTableMenu(null);
                setSelectedTableArea(null);
              }}
              type="button"
            >
              {tableMenu.dimension === 'row' ? '删除整行' : '删除整列'}
            </button>
          </div>
        ) : null}
      </div>

    </div>
  );
}

function DailyReviewNode({ id, data, selected }: NodeProps<RenderNode>) {
  const review = data.dailyReview ?? createDefaultDailyReview();
  const activeRecord = review.records.find((record) => record.date === review.activeDate) ?? review.records[0] ?? createDailyReviewRecord(getDefaultDate());
  const tableWrapRef = useRef<HTMLDivElement | null>(null);
  const [stockTypeMenu, setStockTypeMenu] = useState<{ stockId: string; x: number; y: number } | null>(null);

  const commit = (nextReview: DailyReviewModel) => data.onDailyReviewChange(id, normalizeDailyReview(nextReview));
  const updateRecord = (patch: Partial<DailyReviewRecord>) => {
    commit({
      ...review,
      records: review.records.map((record) =>
        record.id === activeRecord.id ? { ...record, ...patch } : record
      )
    });
  };
  const updateStock = (stockId: string, patch: Partial<DailyReviewStock>) => {
    updateRecord({
      stocks: activeRecord.stocks.map((stock) =>
        stock.id === stockId ? { ...stock, ...patch } : stock
      )
    });
  };
  const insertStock = (index: number) => {
    const insertIndex = Math.min(Math.max(index, 0), activeRecord.stocks.length);
    updateRecord({
      stocks: [
        ...activeRecord.stocks.slice(0, insertIndex),
        createDailyReviewStock(''),
        ...activeRecord.stocks.slice(insertIndex)
      ]
    });
  };
  const removeStock = (stockId: string) => {
    updateRecord({
      stocks: activeRecord.stocks.filter((stock) => stock.id !== stockId)
    });
  };
  const updateActiveRecordDate = (nextDate: string) => {
    if (!nextDate) {
      return;
    }
    if (review.records.some((record) => record.id !== activeRecord.id && record.date === nextDate)) {
      commit({ ...review, activeDate: nextDate });
      return;
    }
    commit({
      ...review,
      activeDate: nextDate,
      records: review.records.map((record) =>
        record.id === activeRecord.id ? { ...record, date: nextDate } : record
      )
    });
  };
  const openStockTypeMenu = (event: React.MouseEvent, stockId: string) => {
    event.preventDefault();
    event.stopPropagation();
    const container = tableWrapRef.current;
    const containerRect = container?.getBoundingClientRect();
    setStockTypeMenu({
      stockId,
      x: container && containerRect ? event.clientX - containerRect.left + container.scrollLeft : 0,
      y: container && containerRect ? event.clientY - containerRect.top + container.scrollTop : 0
    });
  };
  const addTodayRecord = () => {
    const today = getDefaultDate();
    if (review.records.some((record) => record.date === today)) {
      commit({ ...review, activeDate: today });
      return;
    }
    const sourceRecord = activeRecord ?? review.records[review.records.length - 1];
    const nextRecord = createDailyReviewRecord(today, sourceRecord?.stocks ?? []);
    commit({
      activeDate: today,
      records: [...review.records, nextRecord]
    });
  };

  return (
    <div
      className={`canvas-node daily-review-node ${selected ? 'selected' : ''} ${data.showHandles ? 'handles-visible' : ''} ${data.isHidden ? 'node-hidden' : ''}`}
      onMouseEnter={() => data.onHoverChange(id, true)}
      onMouseLeave={() => data.onHoverChange(id, false)}
    >
      <NodeResizer isVisible={selected} minWidth={520} minHeight={360} keepAspectRatio={false} onResizeEnd={(_, params: any) => data.onResizeStop(id, params.width, params.height)} />
      <NodeHandles />
      <div className="daily-review-header">
        <div>
          <div className="daily-review-kicker">每日复盘</div>
          <RichTextEditor
            className="daily-review-title nodrag"
            value={data.title}
            textStyle={getDailyReviewTitleStyle(data.titleStyle)}
            onCommit={(value) => data.onFieldChange(id, 'title', value)}
            onFocusInput={() => data.onInputFocus(id, 'title')}
            onBlurInput={() => data.onInputBlur(id)}
            onCompositionChange={data.onCompositionChange}
          />
        </div>
        <div className="daily-review-actions">
          <input
            className="daily-review-date nodrag"
            type="date"
            value={activeRecord.date}
            onChange={(event) => updateActiveRecordDate(event.target.value)}
            onPointerDown={stopInputPointerEvent}
            onMouseDown={stopInputPointerEvent}
          />
          <select
            className="nodrag"
            value={review.activeDate}
            onChange={(event) => commit({ ...review, activeDate: event.target.value })}
            onPointerDown={stopInputPointerEvent}
            onMouseDown={stopInputPointerEvent}
          >
            {review.records.map((record) => (
              <option key={record.id} value={record.date}>{record.date}</option>
            ))}
          </select>
          <button className="node-chip" onClick={addTodayRecord} type="button">新增今日</button>
        </div>
      </div>

      <div className="daily-review-table-wrap" ref={tableWrapRef} onWheel={handleScrollableWheel}>
        <table className="daily-review-table">
          <thead>
            <tr>
              <th>股票名称</th>
              <th>涨幅</th>
              <th>趋势</th>
              <th>关键点位</th>
              <th>备注</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {activeRecord.stocks.map((stock, stockIndex) => (
              <tr key={stock.id} onContextMenu={(event) => openStockTypeMenu(event, stock.id)}>
                <td className="daily-review-name-cell">
                  <span className={`stock-type-star ${stock.stockType || 'empty'}`} aria-hidden="true">
                    {stock.stockType ? '★' : ''}
                  </span>
                  <RichTextEditor
                    className="daily-review-field nodrag"
                    value={stock.name}
                    textStyle={data.contentStyle}
                    onCommit={(value) => updateStock(stock.id, { name: value })}
                    onFocusInput={() => data.onInputFocus(id, 'content', { dailyReviewField: 'stockName', dailyReviewStockId: stock.id })}
                    onBlurInput={() => data.onInputBlur(id)}
                    onCompositionChange={data.onCompositionChange}
                  />
                  <button
                    aria-label={`在第 ${stockIndex + 1} 行后新增股票`}
                    className="table-insert-control daily-review-row-insert"
                    onClick={(event) => {
                      event.stopPropagation();
                      insertStock(stockIndex + 1);
                    }}
                    type="button"
                  >
                    +
                  </button>
                </td>
                <td>
                  <div className="gain-field">
                    <input className="nodrag gain-input" placeholder="+0.00" value={stock.gain} onChange={(event) => updateStock(stock.id, { gain: event.target.value })} onPointerDown={stopInputPointerEvent} onMouseDown={stopInputPointerEvent} />
                    <span>%</span>
                  </div>
                </td>
                <td>
                  <select className="nodrag" value={stock.trend} onChange={(event) => updateStock(stock.id, { trend: event.target.value as TrendType })} onPointerDown={stopInputPointerEvent} onMouseDown={stopInputPointerEvent}>
                    {TREND_OPTIONS.map((trend) => (
                      <option key={trend || 'empty'} value={trend}>{trend || '未选'}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <select
                    className="nodrag"
                    value={stock.keyPoints[0] ?? ''}
                    onChange={(event) => updateStock(stock.id, { keyPoints: event.target.value ? [event.target.value as KeyPointType] : [] })}
                    onPointerDown={stopInputPointerEvent}
                    onMouseDown={stopInputPointerEvent}
                  >
                    <option value="">未选</option>
                    {KEY_POINT_OPTIONS.map((point) => (
                      <option key={point} value={point}>{point}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <RichTextEditor
                    className="daily-review-field nodrag"
                    value={stock.note}
                    textStyle={data.contentStyle}
                    onCommit={(value) => updateStock(stock.id, { note: value })}
                    onFocusInput={() => data.onInputFocus(id, 'content', { dailyReviewField: 'stockNote', dailyReviewStockId: stock.id })}
                    onBlurInput={() => data.onInputBlur(id)}
                    onCompositionChange={data.onCompositionChange}
                  />
                </td>
                <td>
                  <button className="daily-review-remove" onClick={() => removeStock(stock.id)} type="button">×</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button
          aria-label="新增第一只股票"
          className="table-insert-control daily-review-insert-first"
          onClick={() => insertStock(0)}
          type="button"
        >
          +
        </button>
        {stockTypeMenu ? (
          <div
            className="daily-review-stock-type-menu"
            style={{ left: stockTypeMenu.x, top: stockTypeMenu.y }}
            onMouseDown={stopInputPointerEvent}
            onClick={stopInputPointerEvent}
          >
            {DAILY_REVIEW_STOCK_TYPE_OPTIONS.map((option) => (
              <button
                className="context-menu-button"
                key={option.value || 'empty'}
                onClick={() => {
                  updateStock(stockTypeMenu.stockId, { stockType: option.value });
                  setStockTypeMenu(null);
                }}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="daily-review-comment">
        <span>板块评语</span>
        <RichTextEditor
          className="daily-review-comment-editor nodrag"
          value={activeRecord.comment}
          textStyle={data.contentStyle}
          onCommit={(value) => updateRecord({ comment: value })}
          onFocusInput={() => data.onInputFocus(id, 'content', { dailyReviewField: 'comment' })}
          onBlurInput={() => data.onInputBlur(id)}
          onCompositionChange={data.onCompositionChange}
        />
      </div>
    </div>
  );
}

function StickerNode({ id, data, selected }: NodeProps<RenderNode>) {
  return (
    <div
      className={`canvas-node sticker-node ${selected ? 'selected' : ''} ${data.showHandles ? 'handles-visible' : ''} ${data.isHidden ? 'node-hidden' : ''}`}
      onMouseEnter={() => data.onHoverChange(id, true)}
      onMouseLeave={() => data.onHoverChange(id, false)}
    >
      <NodeResizer isVisible={selected} minWidth={48} minHeight={48} keepAspectRatio onResizeEnd={(_, params: any) => data.onResizeStop(id, params.width, params.height)} />
      <NodeHandles />
      <StickerShape type={isStickerType(data.shapeType) ? data.shapeType : 'sun'} />
    </div>
  );
}

function StickerShape({ type }: { type: StickerType }) {
  if (type === 'heart') {
    return (
      <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M50 86C26 66 14 52 14 35c0-12 9-21 21-21 7 0 12 3 15 9 3-6 8-9 15-9 12 0 21 9 21 21 0 17-12 31-36 51Z" fill="#fb7185" stroke="#be123c" strokeWidth="5" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'cloud') {
    return (
      <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M27 70c-11 0-19-8-19-18s8-18 19-18c4-14 16-23 31-20 13 3 21 13 21 26 8 2 13 8 13 16 0 9-7 14-17 14H27Z" fill="#bfdbfe" stroke="#2563eb" strokeWidth="5" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'flower') {
    return (
      <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
        <g fill="#f9a8d4" stroke="#be185d" strokeWidth="4">
          <ellipse cx="50" cy="25" rx="14" ry="20" />
          <ellipse cx="50" cy="75" rx="14" ry="20" />
          <ellipse cx="25" cy="50" rx="20" ry="14" />
          <ellipse cx="75" cy="50" rx="20" ry="14" />
        </g>
        <circle cx="50" cy="50" r="15" fill="#fde68a" stroke="#b45309" strokeWidth="4" />
      </svg>
    );
  }
  if (type === 'flag') {
    return (
      <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M25 87V13" stroke="#334155" strokeWidth="6" strokeLinecap="round" />
        <path d="M28 16h50l-9 18 9 18H28V16Z" fill="#60a5fa" stroke="#1d4ed8" strokeWidth="5" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'check') {
    return (
      <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="39" fill="#bbf7d0" stroke="#15803d" strokeWidth="5" />
        <path d="M30 51l14 15 28-34" fill="none" stroke="#15803d" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'alert') {
    return (
      <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M50 10 92 84H8L50 10Z" fill="#fde68a" stroke="#b45309" strokeWidth="5" strokeLinejoin="round" />
        <path d="M50 35v24" stroke="#92400e" strokeWidth="8" strokeLinecap="round" />
        <circle cx="50" cy="72" r="5" fill="#92400e" />
      </svg>
    );
  }
  if (type === 'idea') {
    return (
      <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M32 44c0-12 8-22 18-22s18 10 18 22c0 9-5 14-10 20H42c-5-6-10-11-10-20Z" fill="#fde047" stroke="#a16207" strokeWidth="5" strokeLinejoin="round" />
        <path d="M42 73h16M44 84h12" stroke="#6b4f12" strokeWidth="6" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'rocket') {
    return (
      <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M58 12c13 3 24 14 27 27L57 67 33 43 58 12Z" fill="#e0f2fe" stroke="#0369a1" strokeWidth="5" strokeLinejoin="round" />
        <circle cx="62" cy="38" r="8" fill="#93c5fd" stroke="#0369a1" strokeWidth="4" />
        <path d="M35 62 20 78l3-22M38 65 22 80l22-3" fill="#fb923c" stroke="#c2410c" strokeWidth="4" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'pin') {
    return (
      <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M50 8c15 0 28 12 28 27 0 22-28 57-28 57S22 57 22 35C22 20 35 8 50 8Z" fill="#f87171" stroke="#b91c1c" strokeWidth="5" />
        <circle cx="50" cy="35" r="11" fill="#fee2e2" stroke="#b91c1c" strokeWidth="4" />
      </svg>
    );
  }
  if (type === 'smile') {
    return (
      <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="39" fill="#fde047" stroke="#a16207" strokeWidth="5" />
        <circle cx="36" cy="42" r="5" fill="#713f12" />
        <circle cx="64" cy="42" r="5" fill="#713f12" />
        <path d="M32 59c8 12 28 12 36 0" fill="none" stroke="#713f12" strokeWidth="6" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'moon') {
    return (
      <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M67 88C42 88 22 68 22 43c0-14 7-28 18-36-2 6-3 12-3 19 0 25 20 45 45 45 4 0 8 0 12-1-8 11-18 18-27 18Z" fill="#f8d66d" />
        <path d="M67 88C42 88 22 68 22 43c0-14 7-28 18-36-2 6-3 12-3 19 0 25 20 45 45 45 4 0 8 0 12-1-8 11-18 18-27 18Z" fill="none" stroke="#a86d1d" strokeWidth="5" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'star') {
    return (
      <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M50 7l12 28 30 3-23 20 7 30-26-16-26 16 7-30L8 38l30-3 12-28Z" fill="#ffd84d" stroke="#a86d1d" strokeWidth="5" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg className="sticker-svg" viewBox="0 0 100 100" aria-hidden="true">
      <g stroke="#b45309" strokeWidth="5" strokeLinecap="round">
        <path d="M50 5v13M50 82v13M5 50h13M82 50h13M18 18l10 10M72 72l10 10M82 18 72 28M28 72 18 82" />
      </g>
      <circle cx="50" cy="50" r="28" fill="#facc15" stroke="#b45309" strokeWidth="5" />
    </svg>
  );
}

function NodeHandles() {
  return (
    <>
      <Handle className="edge-handle edge-handle-source" type="source" id="top" position={Position.Top} />
      <Handle className="edge-handle edge-handle-source" type="source" id="right" position={Position.Right} />
      <Handle className="edge-handle edge-handle-source" type="source" id="bottom" position={Position.Bottom} />
      <Handle className="edge-handle edge-handle-source" type="source" id="left" position={Position.Left} />
    </>
  );
}

function buildFlowNodes(detail: ReviewDetail): FlowNode[] {
  const cellGroups: Record<string, ReviewTableCellRecord[]> = {};
  detail.table_cells.forEach((cell) => {
    cellGroups[cell.node_key] = [...(cellGroups[cell.node_key] ?? []), cell];
  });

  return detail.nodes.map((node) => {
    const width = node.width || (node.node_type === 'dailyReview' ? 680 : node.node_type === 'table' ? 420 : 240);
    const height = node.height || (node.node_type === 'dailyReview' ? 420 : node.node_type === 'table' ? 280 : 150);
    const textStyles = normalizeNodeTextStyles(node.style);
    return {
      id: node.node_key,
      type: mapNodeType(node.node_type),
      position: {
        x: node.x,
        y: node.y
      },
      style: {
        width,
        height
      },
      data: {
        nodeType: normalizeNodeType(node.node_type),
        shapeType: normalizeShapeType(node.shape_type, node.node_type),
        level: node.level ?? 1,
        title: node.title ?? '',
        content: node.content ?? '',
        collapsed: Boolean(node.collapsed),
        parentKey: node.parent_key ?? null,
        table: node.node_type === 'table' ? hydrateTable(node, cellGroups[node.node_key] ?? []) : undefined,
        dailyReview: node.node_type === 'dailyReview' ? hydrateDailyReview(node.extra) : undefined,
        textStyle: textStyles.contentStyle,
        titleStyle: textStyles.titleStyle,
        contentStyle: textStyles.contentStyle,
        backgroundColor: typeof node.style?.backgroundColor === 'string' ? node.style.backgroundColor : undefined,
        width,
        height
      }
    };
  });
}

function buildFlowEdges(detail: ReviewDetail): Edge[] {
  return detail.edges.map((edge) => ({
    id: edge.edge_key,
    source: edge.source_node_key,
    sourceHandle: normalizeSourceHandle(edge.source_handle || 'right'),
    target: edge.target_node_key,
    targetHandle: normalizeSourceHandle(edge.target_handle || 'left'),
    label: edge.label || '',
    type: 'smoothstep',
    labelBgPadding: edge.label ? [8, 5] : undefined,
    labelBgBorderRadius: edge.label ? 4 : undefined,
    labelBgStyle: edge.label ? { fill: '#ffffff', fillOpacity: 0.96, stroke: '#d8e2df', strokeWidth: 1 } : undefined,
    labelStyle: edge.label ? { fill: '#173439', fontSize: 12, fontWeight: 600 } : undefined,
    markerEnd: {
      type: MarkerType.ArrowClosed
    },
    style: {
      stroke: DEFAULT_EDGE_COLOR,
      strokeWidth: DEFAULT_EDGE_WIDTH,
      ...(edge.style ?? {})
    }
  }));
}

function serializeNodes(nodes: FlowNode[]): ReviewNodeRecord[] {
  return nodes.map((node, index) => ({
    node_key: node.id,
    parent_key: node.data.parentKey ?? null,
    node_type: node.data.nodeType,
    shape_type: node.data.shapeType,
    level: node.data.level,
    title: node.data.title,
    content: node.data.content,
    x: node.position.x,
    y: node.position.y,
    width: node.data.width,
    height: node.data.height,
    sort_order: index,
    collapsed: node.data.collapsed,
    style: {
      ...node.data.contentStyle,
      titleStyle: node.data.titleStyle,
      contentStyle: node.data.contentStyle,
      backgroundColor: node.data.backgroundColor
    },
    extra: serializeNodeExtra(node)
  }));
}

function serializeNodeExtra(node: FlowNode): Record<string, unknown> | null {
  if (node.data.nodeType === 'table' && node.data.table) {
    return {
      rows: node.data.table.rows,
      cols: node.data.table.cols,
      col_widths: node.data.table.colWidths,
      row_heights: node.data.table.rowHeights
    };
  }
  if (node.data.nodeType === 'dailyReview' && node.data.dailyReview) {
    return {
      dailyReview: cloneDailyReview(node.data.dailyReview)
    };
  }
  return null;
}

function serializeEdges(edges: Edge[]): ReviewEdgeRecord[] {
  return edges.map((edge) => ({
    edge_key: edge.id,
    source_node_key: edge.source,
    source_handle: normalizeSourceHandle(edge.sourceHandle ?? ''),
    target_node_key: edge.target,
    target_handle: normalizeTargetHandle(edge.targetHandle ?? ''),
    label: typeof edge.label === 'string' ? edge.label : '',
    style: edge.style
      ? {
          stroke: edge.style.stroke,
          strokeWidth: edge.style.strokeWidth
        } as Record<string, unknown>
      : null
  }));
}

function serializeTableCells(nodes: FlowNode[]): ReviewTableCellRecord[] {
  return nodes.flatMap((node) => {
    if (node.data.nodeType !== 'table' || !node.data.table) {
      return [];
    }
    const table = node.data.table;
    const cells: ReviewTableCellRecord[] = [];
    for (let rowIndex = 0; rowIndex < table.rows; rowIndex += 1) {
      for (let colIndex = 0; colIndex < table.cols; colIndex += 1) {
        cells.push({
          node_key: node.id,
          row_index: rowIndex,
          col_index: colIndex,
          cell_key: `${node.id}-${rowIndex}-${colIndex}`,
          content: table.cells[getCellKey(rowIndex, colIndex)] ?? '',
          width: table.colWidths[colIndex] ?? 160,
          height: table.rowHeights[rowIndex] ?? 44,
          row_span: 1,
          col_span: 1,
          style: null
        });
      }
    }
    return cells;
  });
}

function mapNodeType(nodeType: string) {
  if (nodeType === 'table') {
    return 'tableNode';
  }
  if (nodeType === 'dailyReview') {
    return 'dailyReviewNode';
  }
  if (nodeType === 'sticker') {
    return 'stickerNode';
  }
  if (nodeType === 'date') {
    return 'dateNode';
  }
  if (nodeType === 'text') {
    return 'textNode';
  }
  return 'shapeNode';
}

function normalizeNodeType(nodeType: string): CanvasNodeState['nodeType'] {
  if (nodeType === 'table' || nodeType === 'text' || nodeType === 'date' || nodeType === 'sticker' || nodeType === 'dailyReview') {
    return nodeType;
  }
  return 'shape';
}

function normalizeShapeType(shapeType: string, nodeType: string): CanvasNodeState['shapeType'] {
  if (nodeType === 'sticker') {
    return isStickerType(shapeType) ? shapeType : 'sun';
  }
  return shapeType === 'circle' ? 'circle' : shapeType === 'rect' ? 'rect' : '';
}

function isStickerType(value: unknown): value is StickerType {
  return typeof value === 'string' && STICKER_OPTIONS.some((sticker) => sticker.type === value);
}

function hydrateTable(node: ReviewNodeRecord, cells: ReviewTableCellRecord[]): TableModel {
  const extra = node.extra ?? {};
  const rows = Number(extra.rows ?? inferTableLength(cells, 'row')) || 2;
  const cols = Number(extra.cols ?? inferTableLength(cells, 'col')) || 2;
  const colWidths = Array.isArray(extra.col_widths) ? (extra.col_widths as number[]).slice(0, cols) : [];
  const rowHeights = Array.isArray(extra.row_heights) ? (extra.row_heights as number[]).slice(0, rows) : [];

  while (colWidths.length < cols) {
    colWidths.push(cells.find((cell) => cell.col_index === colWidths.length)?.width ?? 160);
  }

  while (rowHeights.length < rows) {
    rowHeights.push(cells.find((cell) => cell.row_index === rowHeights.length)?.height ?? 44);
  }

  const contentMap: Record<string, string> = {};
  cells.forEach((cell) => {
    contentMap[getCellKey(cell.row_index, cell.col_index)] = cell.content ?? '';
  });

  return {
    rows,
    cols,
    colWidths,
    rowHeights,
    cells: contentMap
  };
}

function inferTableLength(cells: ReviewTableCellRecord[], dimension: 'row' | 'col') {
  if (cells.length === 0) {
    return 2;
  }
  const indexes = cells.map((cell) => (dimension === 'row' ? cell.row_index : cell.col_index));
  return Math.max(...indexes) + 1;
}

function createNode(
  tool: Exclude<ToolMode, null>,
  position: { x: number; y: number },
  level: number,
  parentKey: string | null,
  tableRows: number,
  tableCols: number,
  textStyleDefaults: TextStyleDefaults = getDefaultTextStyleDefaults(),
  options: { autoFocusContent?: boolean; autoRemoveWhenBlank?: boolean } = {}
): FlowNode {
  if (tool.kind === 'table') {
    const table = createEmptyTable(tableRows, tableCols);
    const width = Math.max(420, 120 + table.colWidths.reduce((sum, value) => sum + value, 0));
    const height = Math.max(260, 168 + table.rowHeights.reduce((sum, value) => sum + value, 0));
    return {
      id: makeId('node'),
      type: 'tableNode',
      position,
      style: {
        width,
        height
      },
      data: {
        nodeType: 'table',
        shapeType: '',
        level,
        title: '',
        content: '',
        collapsed: false,
        parentKey,
        table,
        textStyle: textStyleDefaults.content,
        titleStyle: textStyleDefaults.title,
        contentStyle: textStyleDefaults.content,
        autoFocusContent: options.autoFocusContent,
        autoRemoveWhenBlank: options.autoRemoveWhenBlank,
        width,
        height
      }
    };
  }

  if (tool.kind === 'dailyReview') {
    const width = 680;
    const height = 430;
    return {
      id: makeId('node'),
      type: 'dailyReviewNode',
      position,
      style: {
        width,
        height
      },
      data: {
        nodeType: 'dailyReview',
        shapeType: '',
        level,
        title: '板块每日复盘',
        content: getDefaultDate(),
        collapsed: false,
        parentKey,
        dailyReview: createDefaultDailyReview(),
        textStyle: textStyleDefaults.content,
        titleStyle: textStyleDefaults.title,
        contentStyle: textStyleDefaults.content,
        autoFocusContent: options.autoFocusContent,
        autoRemoveWhenBlank: options.autoRemoveWhenBlank,
        width,
        height
      }
    };
  }

  if (tool.kind === 'text') {
    const width = 120;
    const height = 32;
    return {
      id: makeId('node'),
      type: 'textNode',
      position,
      style: {
        width,
        height
      },
      data: {
        nodeType: 'text',
        shapeType: '',
        level,
        title: '',
        content: '',
        collapsed: false,
        parentKey,
        textStyle: textStyleDefaults.content,
        titleStyle: textStyleDefaults.title,
        contentStyle: textStyleDefaults.content,
        autoFocusContent: options.autoFocusContent,
        autoRemoveWhenBlank: options.autoRemoveWhenBlank,
        width,
        height
      }
    };
  }

  if (tool.kind === 'date') {
    const width = 220;
    const height = 112;
    return {
      id: makeId('node'),
      type: 'dateNode',
      position,
      style: {
        width,
        height
      },
      data: {
        nodeType: 'date',
        shapeType: '',
        level,
        title: 'Date',
        content: getDefaultDate(),
        collapsed: false,
        parentKey,
        textStyle: textStyleDefaults.content,
        titleStyle: textStyleDefaults.title,
        contentStyle: textStyleDefaults.content,
        autoFocusContent: options.autoFocusContent,
        autoRemoveWhenBlank: options.autoRemoveWhenBlank,
        width,
        height
      }
    };
  }

  if (tool.kind === 'sticker') {
    const width = 110;
    const height = 110;
    const title = STICKER_OPTIONS.find((sticker) => sticker.type === tool.stickerType)?.label ?? '贴纸';
    return {
      id: makeId('node'),
      type: 'stickerNode',
      position,
      style: {
        width,
        height
      },
      data: {
        nodeType: 'sticker',
        shapeType: tool.stickerType,
        level,
        title,
        content: '',
        collapsed: false,
        parentKey,
        textStyle: textStyleDefaults.content,
        titleStyle: textStyleDefaults.title,
        contentStyle: textStyleDefaults.content,
        autoFocusContent: options.autoFocusContent,
        autoRemoveWhenBlank: options.autoRemoveWhenBlank,
        width,
        height
      }
    };
  }

  if (tool.kind !== 'shape') {
    throw new Error('Unsupported tool');
  }

  const width = tool.shapeType === 'circle' ? 220 : 260;
  const height = tool.shapeType === 'circle' ? 220 : 160;
  return {
    id: makeId('node'),
    type: 'shapeNode',
    position,
    style: {
      width,
      height
    },
    data: {
      nodeType: 'shape',
      shapeType: tool.shapeType,
      level,
      title: tool.shapeType === 'circle' ? 'Circle' : 'Box',
      content: '',
      collapsed: false,
      parentKey,
      textStyle: textStyleDefaults.content,
      titleStyle: textStyleDefaults.title,
      contentStyle: textStyleDefaults.content,
      autoFocusContent: options.autoFocusContent,
      autoRemoveWhenBlank: options.autoRemoveWhenBlank,
      width,
      height
    }
  };
}

function createEmptyTable(rows: number, cols: number): TableModel {
  return {
    rows,
    cols,
    colWidths: Array.from({ length: cols }, () => 160),
    rowHeights: Array.from({ length: rows }, () => 44),
    cells: {}
  };
}

function createDailyReviewStock(name: string): DailyReviewStock {
  return {
    id: makeId('stock'),
    name,
    gain: '',
    trend: '',
    keyPoints: [],
    stockType: '',
    note: ''
  };
}

function createDailyReviewRecord(date: string, sourceStocks: DailyReviewStock[] = []): DailyReviewRecord {
  const stocks = sourceStocks.length
    ? sourceStocks.map((stock) => ({
        ...createDailyReviewStock(stock.name),
        stockType: stock.stockType
      }))
    : [createDailyReviewStock('')];
  return {
    id: makeId('day'),
    date,
    comment: '',
    stocks
  };
}

function createDefaultDailyReview(): DailyReviewModel {
  const date = getDefaultDate();
  return {
    activeDate: date,
    records: [createDailyReviewRecord(date)]
  };
}

function cloneDailyReview(review: DailyReviewModel): DailyReviewModel {
  return {
    activeDate: review.activeDate,
    records: review.records.map((record) => ({
      ...record,
      stocks: record.stocks.map((stock) => ({
        ...stock,
        keyPoints: [...stock.keyPoints]
      }))
    }))
  };
}

function hydrateDailyReview(extra?: Record<string, unknown> | null): DailyReviewModel {
  const raw = isRecord(extra?.dailyReview) ? extra.dailyReview : extra;
  return normalizeDailyReview(raw);
}

function normalizeDailyReview(value: unknown): DailyReviewModel {
  if (!isRecord(value) || !Array.isArray(value.records)) {
    return createDefaultDailyReview();
  }
  const records = value.records.flatMap((item): DailyReviewRecord[] => {
    if (!isRecord(item)) {
      return [];
    }
    const date = typeof item.date === 'string' && item.date ? item.date : getDefaultDate();
    const rawStocks = Array.isArray(item.stocks) ? item.stocks : [];
    const stocks = rawStocks.flatMap((stock): DailyReviewStock[] => {
      if (!isRecord(stock)) {
        return [];
      }
      const trend = typeof stock.trend === 'string' && TREND_OPTIONS.includes(stock.trend as TrendType)
        ? stock.trend as TrendType
        : '';
      const keyPoints = Array.isArray(stock.keyPoints)
        ? stock.keyPoints.filter((point): point is KeyPointType => KEY_POINT_OPTIONS.includes(point as KeyPointType))
        : [];
      return [{
        id: typeof stock.id === 'string' ? stock.id : makeId('stock'),
        name: typeof stock.name === 'string' ? stock.name : '',
        gain: typeof stock.gain === 'string' ? stock.gain : '',
        trend,
        keyPoints,
        stockType: isDailyReviewStockType(stock.stockType) ? stock.stockType : '',
        note: typeof stock.note === 'string' ? stock.note : ''
      }];
    });
    return [{
      id: typeof item.id === 'string' ? item.id : makeId('day'),
      date,
      comment: typeof item.comment === 'string' ? item.comment : '',
      stocks: stocks.length ? stocks : [createDailyReviewStock('')]
    }];
  });
  const safeRecords = records.length ? records : [createDailyReviewRecord(getDefaultDate())];
  const activeDate = typeof value.activeDate === 'string' && safeRecords.some((record) => record.date === value.activeDate)
    ? value.activeDate
    : safeRecords[safeRecords.length - 1].date;
  return { activeDate, records: safeRecords };
}

function isDailyReviewStockType(value: unknown): value is DailyReviewStockType {
  return typeof value === 'string' && DAILY_REVIEW_STOCK_TYPE_OPTIONS.some((option) => option.value === value);
}

function pruneTableCells(cells: Record<string, string>, rows: number, cols: number) {
  return Object.fromEntries(
    Object.entries(cells).filter(([key]) => {
      const [rowIndex, colIndex] = key.split(':').map(Number);
      return rowIndex < rows && colIndex < cols;
    })
  );
}

function insertTableRowCells(cells: Record<string, string>, index: number) {
  const nextCells: Record<string, string> = {};
  Object.entries(cells).forEach(([key, value]) => {
    const [rowIndex, colIndex] = key.split(':').map(Number);
    const nextRowIndex = rowIndex >= index ? rowIndex + 1 : rowIndex;
    nextCells[getCellKey(nextRowIndex, colIndex)] = value;
  });
  return nextCells;
}

function deleteTableRowCells(cells: Record<string, string>, index: number) {
  const nextCells: Record<string, string> = {};
  Object.entries(cells).forEach(([key, value]) => {
    const [rowIndex, colIndex] = key.split(':').map(Number);
    if (rowIndex === index) {
      return;
    }
    const nextRowIndex = rowIndex > index ? rowIndex - 1 : rowIndex;
    nextCells[getCellKey(nextRowIndex, colIndex)] = value;
  });
  return nextCells;
}

function insertTableColCells(cells: Record<string, string>, index: number) {
  const nextCells: Record<string, string> = {};
  Object.entries(cells).forEach(([key, value]) => {
    const [rowIndex, colIndex] = key.split(':').map(Number);
    const nextColIndex = colIndex >= index ? colIndex + 1 : colIndex;
    nextCells[getCellKey(rowIndex, nextColIndex)] = value;
  });
  return nextCells;
}

function deleteTableColCells(cells: Record<string, string>, index: number) {
  const nextCells: Record<string, string> = {};
  Object.entries(cells).forEach(([key, value]) => {
    const [rowIndex, colIndex] = key.split(':').map(Number);
    if (colIndex === index) {
      return;
    }
    const nextColIndex = colIndex > index ? colIndex - 1 : colIndex;
    nextCells[getCellKey(rowIndex, nextColIndex)] = value;
  });
  return nextCells;
}

function getSpreadsheetColumnName(index: number) {
  let value = index + 1;
  let name = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

function getCellKey(rowIndex: number, colIndex: number) {
  return `${rowIndex}:${colIndex}`;
}

function hydrateDrawings(viewport?: (ViewportState & { drawings?: unknown }) | null): DrawStroke[] {
  const rawDrawings = viewport?.drawings;
  if (!Array.isArray(rawDrawings)) {
    return [];
  }
  return rawDrawings.flatMap((item) => {
    const stroke = item as Partial<DrawStroke>;
    if (!Array.isArray(stroke.points)) {
      return [];
    }
    const points = stroke.points
      .map((point) => point as Partial<DrawPoint>)
      .filter((point): point is DrawPoint => Number.isFinite(point.x) && Number.isFinite(point.y));
    if (points.length < 2) {
      return [];
    }
    return [{
      id: typeof stroke.id === 'string' ? stroke.id : makeId('draw'),
      color: typeof stroke.color === 'string' ? stroke.color : DEFAULT_DRAW_COLOR,
      width: Number.isFinite(stroke.width) ? Number(stroke.width) : DEFAULT_DRAW_WIDTH,
      points
    }];
  });
}

function cloneDrawings(drawings: DrawStroke[]) {
  return drawings.map((stroke) => ({
    ...stroke,
    points: stroke.points.map((point) => ({ ...point }))
  }));
}

function cloneNodes(nodes: FlowNode[]) {
  return nodes.map((node) => ({
    ...node,
    position: { ...node.position },
    style: { ...(node.style ?? {}) },
    data: {
      ...node.data,
      table: node.data.table
        ? {
            ...node.data.table,
            colWidths: [...node.data.table.colWidths],
            rowHeights: [...node.data.table.rowHeights],
            cells: { ...node.data.table.cells }
          }
        : undefined,
      dailyReview: node.data.dailyReview ? cloneDailyReview(node.data.dailyReview) : undefined,
      textStyle: { ...node.data.textStyle },
      titleStyle: { ...node.data.titleStyle },
      contentStyle: { ...node.data.contentStyle },
      backgroundColor: node.data.backgroundColor
    }
  }));
}

function duplicateNode(node: FlowNode): FlowNode {
  const copy = cloneNodes([node])[0];
  const nextId = makeId('node');
  return {
    ...copy,
    id: nextId,
    selected: true,
    position: {
      x: copy.position.x + 36,
      y: copy.position.y + 36
    },
    data: {
      ...copy.data,
      parentKey: copy.data.parentKey ?? null
    }
  };
}

function cloneEdges(edges: Edge[]) {
  return edges.map((edge) => ({
    ...edge,
    style: { ...(edge.style ?? {}) }
  }));
}

function cloneSnapshot(snapshot: CanvasSnapshot): CanvasSnapshot {
  return {
    nodes: cloneNodes(snapshot.nodes),
    edges: cloneEdges(snapshot.edges),
    drawings: cloneDrawings(snapshot.drawings)
  };
}

function getHistoryKey(snapshot: CanvasSnapshot) {
  return JSON.stringify({
    nodes: snapshot.nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: node.position,
      data: {
        nodeType: node.data.nodeType,
        shapeType: node.data.shapeType,
        level: node.data.level,
        title: node.data.title,
        content: node.data.content,
        collapsed: node.data.collapsed,
        parentKey: node.data.parentKey,
        table: node.data.table,
        dailyReview: node.data.dailyReview,
        textStyle: node.data.textStyle,
        titleStyle: node.data.titleStyle,
        contentStyle: node.data.contentStyle,
        backgroundColor: node.data.backgroundColor,
        width: node.data.nodeType === 'text' ? undefined : node.data.width,
        height: node.data.nodeType === 'text' ? undefined : node.data.height
      }
    })),
    edges: snapshot.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      sourceHandle: edge.sourceHandle,
      target: edge.target,
      targetHandle: edge.targetHandle,
      label: edge.label,
      style: edge.style
    })),
    drawings: snapshot.drawings
  });
}

function getCanvasSaveKey(nodes: FlowNode[], edges: Edge[], drawings: DrawStroke[]) {
  return JSON.stringify({
    canvas: getHistoryKey({ nodes, edges, drawings })
  });
}

function getNodeContextTitle(data: CanvasNodeState) {
  if (data.nodeType === 'table') {
    return stripHtml(getVisibleTableTitle(data.title)) || '表格';
  }
  return stripHtml(data.title) || '元素';
}

function getVisibleTableTitle(title: string) {
  return /^\d+\s*x\s*\d+\s*琛ㄦ牸$/i.test(title.trim()) ? '' : title;
}

function stripHtml(value: string) {
  if (!/<[a-z][\s\S]*>/i.test(value)) {
    return value;
  }
  const element = document.createElement('div');
  element.innerHTML = value;
  return element.textContent ?? '';
}

function normalizeEditableHtml(element: HTMLElement) {
  const value = element.innerHTML
    .replace(/<div><br><\/div>/gi, '<br>')
    .replace(/<div>/gi, '<br>')
    .replace(/<\/div>/gi, '')
    .replace(/&nbsp;/gi, ' ');
  return value === '<br>' ? '' : value;
}

function applyRichTextSelectionStyle(style: Partial<TextStyle>): { html: string } | null {
  if (typeof window === 'undefined' || (!style.color && style.fontSize === undefined)) {
    return null;
  }
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }
  const range = selection.getRangeAt(0);
  const editor = getEditableAncestor(range.commonAncestorContainer);
  if (!editor) {
    return null;
  }
  const span = document.createElement('span');
  applyTextStyleToElement(span, style);
  try {
    range.surroundContents(span);
  } catch {
    const fragment = range.extractContents();
    span.appendChild(fragment);
    range.insertNode(span);
  }
  selection.removeAllRanges();
  const nextRange = document.createRange();
  nextRange.selectNodeContents(span);
  selection.addRange(nextRange);
  return { html: normalizeEditableHtml(editor) };
}

function applyInlineTextStyle(value: string, style: Partial<TextStyle>) {
  if (!style.color && style.fontSize === undefined) {
    return value;
  }
  const span = document.createElement('span');
  applyTextStyleToElement(span, style);
  span.innerHTML = value || '<br>';
  return span.outerHTML;
}

function applyTextStyleToElement(element: HTMLElement, style: Partial<TextStyle>) {
  if (style.color) {
    element.style.color = style.color;
  }
  if (style.fontSize !== undefined) {
    element.style.fontSize = `${normalizeTextStyle({ ...DEFAULT_TEXT_STYLE, fontSize: style.fontSize }).fontSize}px`;
  }
}

function getEditableAncestor(node: Node) {
  const element = node.nodeType === Node.ELEMENT_NODE ? node as HTMLElement : node.parentElement;
  return element?.closest('[contenteditable="true"]') as HTMLElement | null;
}

function placeCaretAtEnd(element: HTMLElement) {
  const range = document.createRange();
  range.selectNodeContents(element);
  range.collapse(false);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function getTextInputProps(textStyle: TextStyle) {
  return {
    style: {
      fontSize: `${textStyle.fontSize}px`,
      color: textStyle.color
    },
    onPointerDown: stopInputPointerEvent,
    onMouseDown: stopInputPointerEvent,
    onClick: stopInputPointerEvent,
    onDoubleClick: stopInputPointerEvent,
    onKeyDown: stopInputPointerEvent,
    onKeyUp: stopInputPointerEvent,
    onWheel: handleScrollableWheel
  };
}

function handleScrollableWheel(event: React.WheelEvent<HTMLElement>) {
  const element = event.currentTarget;
  const hasVerticalOverflow = element.scrollHeight > element.clientHeight;
  const hasHorizontalOverflow = element.scrollWidth > element.clientWidth;
  if (!hasVerticalOverflow && !hasHorizontalOverflow) {
    return;
  }
  event.stopPropagation();
}

function stopInputPointerEvent(event: React.SyntheticEvent) {
  event.stopPropagation();
}

function isEditingElement(target: HTMLElement | null) {
  return Boolean(target?.closest('input, textarea, select, button, [contenteditable="true"]'));
}

function dataNumberChange(event: React.ChangeEvent<HTMLInputElement>, onChange: (value: number) => void) {
  onChange(Number(event.target.value));
}

function normalizeTextStyle(style?: Partial<TextStyle> | Record<string, unknown> | null): TextStyle {
  const rawFontSize = Number(style?.fontSize);
  const fontSize = Number.isFinite(rawFontSize)
    ? Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, rawFontSize))
    : DEFAULT_TEXT_STYLE.fontSize;
  const color = typeof style?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(style.color)
    ? style.color
    : DEFAULT_TEXT_STYLE.color;

  return { fontSize, color };
}

function getDailyReviewTitleStyle(style: TextStyle): TextStyle {
  return {
    ...style,
    fontSize: style.fontSize === DEFAULT_TEXT_STYLE.fontSize ? 20 : style.fontSize
  };
}

function getDefaultTextStyleDefaults(): TextStyleDefaults {
  return {
    title: { ...DEFAULT_TEXT_STYLE },
    content: { ...DEFAULT_TEXT_STYLE }
  };
}

function loadTextStyleDefaults(): TextStyleDefaults {
  if (typeof window === 'undefined') {
    return getDefaultTextStyleDefaults();
  }
  try {
    const rawValue = window.localStorage.getItem(TEXT_STYLE_DEFAULTS_STORAGE_KEY);
    if (!rawValue) {
      return getDefaultTextStyleDefaults();
    }
    const parsed = JSON.parse(rawValue) as Partial<Record<TextStyleTarget, Partial<TextStyle>>>;
    return {
      title: normalizeTextStyle(parsed.title),
      content: normalizeTextStyle(parsed.content)
    };
  } catch {
    return getDefaultTextStyleDefaults();
  }
}

function saveTextStyleDefaults(defaults: TextStyleDefaults) {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem(TEXT_STYLE_DEFAULTS_STORAGE_KEY, JSON.stringify(defaults));
}

function normalizeNodeTextStyles(style?: Record<string, unknown> | null) {
  const legacyStyle = normalizeTextStyle(style);
  const rawTitleStyle = style?.titleStyle;
  const rawContentStyle = style?.contentStyle;
  const titleStyle = normalizeTextStyle(
    isRecord(rawTitleStyle) ? rawTitleStyle : legacyStyle
  );
  const contentStyle = normalizeTextStyle(
    isRecord(rawContentStyle) ? rawContentStyle : legacyStyle
  );

  return { titleStyle, contentStyle };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeSourceHandle(handle: string) {
  return handle.replace(/^target-/, '') || 'right';
}

function normalizeTargetHandle(handle: string) {
  const normalized = handle.replace(/^target-/, '') || 'left';
  return normalized;
}

function makeId(prefix: string) {
  const random = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${random}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    },
    ...init
  });

  const payload = (await response.json()) as ApiResponse<T> | { detail?: string };
  if (!response.ok) {
    const detail = 'detail' in payload ? payload.detail : undefined;
    throw new Error(detail || `?????${response.status}`);
  }
  if (!('data' in payload)) {
    throw new Error('????????');
  }
  return payload.data;
}

function getDefaultDateTime() {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  const localDate = new Date(date.getTime() - offset * 60_000);
  return localDate.toISOString().slice(0, 16);
}

function getDefaultDate() {
  return getDefaultDateTime().slice(0, 10);
}

function normalizeDateValue(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  const date = new Date(value);
  if (!Number.isNaN(date.getTime())) {
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 10);
  }
  return getDefaultDate();
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date);
}

function toolClass(selectedTool: ToolMode, kind: 'shape' | 'text' | 'date' | 'table' | 'dailyReview' | 'sticker' | 'draw', shapeType?: 'circle' | 'rect', stickerType?: StickerType) {
  if (!selectedTool) {
    return 'tool-button';
  }
  if (selectedTool.kind !== kind) {
    return 'tool-button';
  }
  if (kind === 'shape' && shapeType && 'shapeType' in selectedTool && selectedTool.shapeType !== shapeType) {
    return 'tool-button';
  }
  if (kind === 'sticker' && stickerType && 'stickerType' in selectedTool && selectedTool.stickerType !== stickerType) {
    return 'tool-button';
  }
  return 'tool-button active';
}

export default App;
