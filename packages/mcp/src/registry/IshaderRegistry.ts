export interface IShaderRegistry {
    id: string;
    name: string;
    description: string;
    dependencies: string[];
     properties: {
    [key: string]: { type: 'number' | 'boolean' | 'string'; default: unknown; min?: number; max?: number; description: string }
  };
  code: string;
};
    
